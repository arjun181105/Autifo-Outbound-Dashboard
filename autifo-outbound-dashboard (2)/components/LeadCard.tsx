import React, { useState, useEffect, useRef } from 'react';
import { Lead, LeadStatus, CallOutcome, PreCallStatus, User } from '../types';
import { Phone, MapPin, Star, Globe, Bot, History, User as UserIcon, ExternalLink, Mic, Square, Save } from 'lucide-react';
import { dataService } from '../services/dataService';
import { getObjectionHandler, getOpenerScript } from '../services/geminiService';

interface LeadCardProps {
  lead: Lead;
  currentUser: User;
  onUpdate: () => void;
}

export const LeadCard: React.FC<LeadCardProps> = ({ lead, currentUser, onUpdate }) => {
  const [stage, setStage] = useState<'PRE_QUAL' | 'READY' | 'IN_CALL' | 'POST_CALL'>('PRE_QUAL');
  
  // Pre-Call State
  const [qualWeb, setQualWeb] = useState(false);
  const [qualReviews, setQualReviews] = useState(false);
  const [qualNiche, setQualNiche] = useState(false);
  const [qualStatus, setQualStatus] = useState<PreCallStatus | ''>('');

  // Call State
  const [startTime, setStartTime] = useState<number | null>(null);
  const [timer, setTimer] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingBlob, setRecordingBlob] = useState<Blob | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  // Wrap Up State
  const [callFinished, setCallFinished] = useState(false);

  // Post Call State
  const [notes, setNotes] = useState('');
  
  // AI State
  const [aiResponse, setAiResponse] = useState('');
  const [loadingAi, setLoadingAi] = useState(false);

  useEffect(() => {
    // Reset state when lead changes
    setStage('PRE_QUAL');
    setQualWeb(false);
    setQualReviews(false);
    setQualNiche(false);
    setQualStatus('');
    setStartTime(null);
    setTimer(0);
    setNotes('');
    setAiResponse('');
    setIsRecording(false);
    setRecordingBlob(null);
    setCallFinished(false);
    chunksRef.current = [];
  }, [lead.id]);

  useEffect(() => {
    let interval: any;
    if (stage === 'IN_CALL' && startTime) {
      interval = setInterval(() => {
        setTimer(Math.floor((Date.now() - startTime) / 1000));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [stage, startTime]);

  const handleQualificationSubmit = () => {
    if (qualStatus !== PreCallStatus.GOOD) {
      // Auto disqualify
      dataService.logCall(lead.id, {
        callerId: currentUser.id,
        callerName: currentUser.username,
        outcome: CallOutcome.NOT_INTERESTED, // Or a specific status for DQ
        notes: `Disqualified: ${qualStatus}`,
        durationSeconds: 0,
        timestamp: new Date().toISOString()
      }, LeadStatus.DISQUALIFIED);
      onUpdate();
    } else {
      setStage('READY');
    }
  };

  const startCall = async () => {
    setStartTime(Date.now());
    setStage('IN_CALL');
  };

  const toggleRecording = async () => {
    if (isRecording) {
      // Stop Recording
      if (mediaRecorderRef.current && mediaRecorderRef.current.state === "recording") {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
    } else {
      // Start Recording
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        mediaRecorderRef.current = new MediaRecorder(stream);
        chunksRef.current = [];

        mediaRecorderRef.current.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };

        mediaRecorderRef.current.onstop = () => {
            const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
            setRecordingBlob(blob);
            stream.getTracks().forEach(track => track.stop()); // Stop mic
        };

        mediaRecorderRef.current.start();
        setIsRecording(true);
      } catch (err) {
        console.error("Mic access denied", err);
        alert("Could not access microphone for recording.");
      }
    }
  };

  const submitOutcome = (outcome: CallOutcome) => {
    if (!notes.trim()) {
      alert("Notes are mandatory!");
      return;
    }

    let nextStatus = LeadStatus.NO_ANSWER; // Default fallthrough to retry list
    
    switch (outcome) {
      case CallOutcome.DEMO_BOOKED: 
        nextStatus = LeadStatus.WARM; 
        break;
        
      case CallOutcome.NOT_INTERESTED:
      case CallOutcome.GATEKEEPER:
        // Gatekeepers now go to Burnt list (Not Interested)
        nextStatus = LeadStatus.NOT_INTERESTED; 
        break;

      case CallOutcome.NO_ANSWER: 
      case CallOutcome.CALLBACK:
      case CallOutcome.NOT_DECISION_MAKER:
        // All these go to the rotation list (No Answer / Retry)
        nextStatus = LeadStatus.NO_ANSWER; 
        break;

      default: 
        nextStatus = LeadStatus.NO_ANSWER;
    }

    // Mock Transcript based on outcome
    const mockTranscript = `Caller: Hi, calling for ${lead.businessName}.\nProspect: [${outcome} Response]...\nCaller: [Closing script]...`;

    // Create a mock URL for the blob (in real app, upload to S3 here)
    const recUrl = recordingBlob ? URL.createObjectURL(recordingBlob) : undefined;

    dataService.logCall(lead.id, {
      callerId: currentUser.id,
      callerName: currentUser.username,
      outcome,
      notes,
      durationSeconds: timer,
      timestamp: new Date().toISOString(),
      recordingUrl: recUrl,
      transcript: mockTranscript
    }, nextStatus);

    onUpdate();
  };

  const requestAIHelp = async (type: string) => {
    setLoadingAi(true);
    let text = '';
    if (type === 'OPENER') {
        text = await getOpenerScript(lead);
    } else {
        text = await getObjectionHandler(lead, type);
    }
    setAiResponse(text);
    setLoadingAi(false);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  const getTimeSince = (dateString: string) => {
    const diff = Date.now() - new Date(dateString).getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);
    
    if (days > 0) return `${days} day${days > 1 ? 's' : ''}`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''}`;
    return 'less than an hour';
  };

  // --- RENDER SECTIONS ---

  const renderPreQual = () => (
    <div className="space-y-4">
      <h3 className="font-bold text-lg text-slate-700">Pre-Call Qualification</h3>
      <div className="grid grid-cols-1 gap-2">
        <label className="flex items-center space-x-2 p-3 border rounded hover:bg-slate-50">
          <input type="checkbox" checked={qualWeb} onChange={e => setQualWeb(e.target.checked)} className="h-5 w-5 text-blue-600" />
          <div className="flex flex-col">
            <span className="font-medium">Website Checks</span>
            {lead.website ? (
              <a 
                href={lead.website} 
                target="_blank" 
                rel="noreferrer" 
                className="text-xs text-blue-600 hover:underline flex items-center"
                onClick={(e) => e.stopPropagation()} // Don't toggle checkbox when clicking link
              >
                {lead.website} <ExternalLink size={10} className="ml-1"/>
              </a>
            ) : <span className="text-xs text-red-400">No website provided</span>}
          </div>
        </label>
        <label className="flex items-center space-x-2 p-3 border rounded hover:bg-slate-50">
          <input type="checkbox" checked={qualReviews} onChange={e => setQualReviews(e.target.checked)} className="h-5 w-5 text-blue-600" />
          <span>Reviews Checked ({lead.googleProfile.reviews} reviews)</span>
        </label>
        <label className="flex items-center space-x-2 p-3 border rounded hover:bg-slate-50">
          <input type="checkbox" checked={qualNiche} onChange={e => setQualNiche(e.target.checked)} className="h-5 w-5 text-blue-600" />
          <span>Correct Niche ({lead.googleProfile.category})</span>
        </label>
      </div>
      
      <div className="pt-2">
        <label className="block text-sm font-medium text-slate-700 mb-1">Lead Status Classification</label>
        <select 
          value={qualStatus} 
          onChange={(e) => setQualStatus(e.target.value as PreCallStatus)}
          className="w-full p-2 border rounded-md"
        >
          <option value="">Select Status...</option>
          <option value={PreCallStatus.GOOD}>✅ Good Lead</option>
          <option value={PreCallStatus.TOO_MANY_REVIEWS}>⚠️ Too Many Reviews</option>
          <option value={PreCallStatus.NOT_ENOUGH_REVIEWS}>⚠️ Not Enough Reviews</option>
          <option value={PreCallStatus.WRONG_NICHE}>⛔ Wrong Niche</option>
        </select>
      </div>

      <button 
        disabled={!qualWeb || !qualReviews || !qualNiche || !qualStatus}
        onClick={handleQualificationSubmit}
        className="w-full py-3 bg-blue-600 text-white font-bold rounded-lg disabled:opacity-50 hover:bg-blue-700 transition"
      >
        Confirm Qualification
      </button>
    </div>
  );

  const renderActiveCall = () => (
    <div className="space-y-6">
       {/* Big Number Display */}
       <div className="text-center py-6 bg-slate-900 rounded-xl text-white shadow-inner">
           <div className="text-xs text-slate-400 uppercase tracking-widest mb-1">Dialing</div>
           <div className="text-4xl md:text-5xl font-black font-mono tracking-wider">{lead.phone}</div>
           <div className="text-slate-400 mt-2 text-sm">{lead.businessName}</div>
       </div>

      <div className="bg-green-50 border border-green-200 p-4 rounded-lg flex justify-between items-center">
        <div className="flex items-center space-x-3">
          <div className="animate-pulse h-4 w-4 bg-green-500 rounded-full"></div>
          <span className="font-bold text-green-800">Call Active</span>
        </div>
        <div className="flex items-center space-x-4">
             {isRecording && <span className="flex items-center text-red-600 text-xs font-bold animate-pulse"><Mic size={12} className="mr-1"/> REC</span>}
             <span className="text-2xl font-mono font-bold text-green-900">{formatTime(timer)}</span>
        </div>
      </div>

      <div className="flex space-x-2">
         <button 
            onClick={toggleRecording}
            className={`flex-1 py-3 rounded font-bold flex items-center justify-center ${isRecording ? 'bg-red-100 text-red-700 border border-red-300' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}
         >
             {isRecording ? <><Square size={16} className="mr-2"/> Stop Recording</> : <><Mic size={16} className="mr-2"/> Record Call</>}
         </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => requestAIHelp('OPENER')} className="p-2 text-sm bg-purple-100 text-purple-700 rounded hover:bg-purple-200 flex items-center justify-center gap-1">
            <Bot size={16} /> Opener
        </button>
        <button onClick={() => requestAIHelp('Not Interested')} className="p-2 text-sm bg-purple-100 text-purple-700 rounded hover:bg-purple-200 flex items-center justify-center gap-1">
            <Bot size={16} /> Obj: Not Interested
        </button>
        <button onClick={() => requestAIHelp('Send Info')} className="p-2 text-sm bg-purple-100 text-purple-700 rounded hover:bg-purple-200 flex items-center justify-center gap-1">
            <Bot size={16} /> Obj: Send Info
        </button>
        <button onClick={() => requestAIHelp('Already Have One')} className="p-2 text-sm bg-purple-100 text-purple-700 rounded hover:bg-purple-200 flex items-center justify-center gap-1">
            <Bot size={16} /> Obj: Competitor
        </button>
      </div>

      {loadingAi && <div className="text-xs text-center text-slate-500">Asking AI Coach...</div>}
      {aiResponse && (
        <div className="bg-purple-50 p-3 rounded border border-purple-200 text-sm text-purple-900 italic">
          "{aiResponse}"
        </div>
      )}

      {/* Checkbox to finish */}
      <div className="pt-4 border-t">
          <label className="flex items-center space-x-3 cursor-pointer">
              <input type="checkbox" checked={callFinished} onChange={e => setCallFinished(e.target.checked)} className="h-6 w-6 text-blue-600 rounded" />
              <span className="font-bold text-lg text-slate-800">Call Finished / Hung Up</span>
          </label>
      </div>

      {/* Outcome Section - Only visible if Call Finished */}
      {callFinished && (
        <div className="space-y-4 animate-in fade-in slide-in-from-top-4 duration-300">
            <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Enter mandatory call notes here..."
                className="w-full h-24 p-2 border rounded-md focus:ring-2 focus:ring-blue-500 bg-slate-800 text-white placeholder-slate-400"
            ></textarea>

            <div className="grid grid-cols-2 gap-3">
                <button onClick={() => submitOutcome(CallOutcome.NO_ANSWER)} className="p-3 bg-gray-200 rounded hover:bg-gray-300 font-medium">No Answer</button>
                <button onClick={() => submitOutcome(CallOutcome.GATEKEEPER)} className="p-3 bg-orange-100 text-orange-800 rounded hover:bg-orange-200 font-medium">Gatekeeper</button>
                <button onClick={() => submitOutcome(CallOutcome.NOT_DECISION_MAKER)} className="p-3 bg-yellow-100 text-yellow-800 rounded hover:bg-yellow-200 font-medium">Not DM</button>
                <button onClick={() => submitOutcome(CallOutcome.CALLBACK)} className="p-3 bg-blue-100 text-blue-800 rounded hover:bg-blue-200 font-medium">Callback Later</button>
                <button onClick={() => submitOutcome(CallOutcome.NOT_INTERESTED)} className="p-3 bg-red-100 text-red-800 rounded hover:bg-red-200 font-medium col-span-2">Not Interested</button>
                <button onClick={() => submitOutcome(CallOutcome.DEMO_BOOKED)} className="p-4 bg-green-600 text-white rounded hover:bg-green-700 font-bold col-span-2 text-lg shadow-md animate-pulse">
                    🎉 DEMO BOOKED
                </button>
            </div>
        </div>
      )}
    </div>
  );
};