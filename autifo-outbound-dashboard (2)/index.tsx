import React, { useState, useEffect, useRef } from 'react';
import ReactDOM from 'react-dom/client';
import { User, Lead, LeadStatus, UserRole, Demo, CallLog } from './types';
import { dataService } from './services/dataService';
import { LeadCard } from './components/LeadCard';
import { LeaderboardWidget, FullLeaderboard } from './components/Leaderboard';
import { Layout, LogOut, Search, Plus, Trash2, Check, X, Upload, List, Edit2, UserPlus, Shield, AlertTriangle, FileText, Mic, Play, ChevronRight, BarChart2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

// --- Login Component ---
const LoginScreen = ({ onLogin }: { onLogin: (u: User) => void }) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const users = dataService.getUsers();
    
    // Check for hardcoded master admin first if DB is fresh or messed up
    if (username === 'Autifo' && password === 'Autifo123') {
        const admin = users.find(u => u.username === 'Autifo');
        if (admin) { onLogin(admin); return; }
    }

    const user = users.find(u => u.username.toLowerCase() === username.toLowerCase());
    
    if (user && user.password === password) {
      onLogin(user);
    } else {
      setError('Invalid username or password');
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl p-8 w-full max-w-md">
        <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-slate-800">Autifo Outbound</h1>
            <p className="text-slate-500 mt-2">Sign in to your dashboard</p>
        </div>
        <form onSubmit={handleLogin} className="space-y-4">
            <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Username</label>
                <input type="text" value={username} onChange={e => setUsername(e.target.value)} className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="Enter username" />
            </div>
            <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Password</label>
                <input type="password" value={password} onChange={e => setPassword(e.target.value)} className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" placeholder="••••••••" />
            </div>
            {error && <div className="text-red-600 text-sm text-center">{error}</div>}
            <button type="submit" className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 transition">Log In</button>
        </form>
      </div>
    </div>
  );
};

// --- Time Zone Modal ---
const TimeZoneModal = ({ onSelect }: { onSelect: (isLate: boolean) => void }) => {
    return (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-xl p-8 max-w-md w-full text-center">
                <h2 className="text-2xl font-bold mb-4">Time Zone Check</h2>
                <p className="text-slate-600 mb-8">Is it currently before or after 6:30 PM Melbourne time?</p>
                <div className="grid grid-cols-2 gap-4">
                    <button onClick={() => onSelect(false)} className="p-4 border-2 border-blue-100 rounded-lg hover:border-blue-500 hover:bg-blue-50 transition">
                        <div className="text-2xl mb-2">☀️</div>
                        <div className="font-bold text-slate-800">Before 6:30 PM</div>
                        <div className="text-xs text-slate-500">Melbourne Leads</div>
                    </button>
                    <button onClick={() => onSelect(true)} className="p-4 border-2 border-indigo-100 rounded-lg hover:border-indigo-500 hover:bg-indigo-50 transition">
                        <div className="text-2xl mb-2">🌙</div>
                        <div className="font-bold text-slate-800">After 6:30 PM</div>
                        <div className="text-xs text-slate-500">Perth Leads Only</div>
                    </button>
                </div>
            </div>
        </div>
    );
}

// --- Main App ---
function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isLateShift, setIsLateShift] = useState<boolean | null>(null);
  const [refreshTrigger, setRefreshTrigger] = useState(0); 
  const [activeTab, setActiveTab] = useState<LeadStatus>(LeadStatus.COLD);

  // Data State
  const [users, setUsers] = useState<User[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [demos, setDemos] = useState<Demo[]>([]);

  // Load Data
  useEffect(() => {
    setUsers(dataService.getUsers());
    setLeads(dataService.getLeads());
    setDemos(dataService.getDemos());
  }, [currentUser, refreshTrigger]);

  const refreshData = () => setRefreshTrigger(prev => prev + 1);

  const handleLogout = () => {
    setCurrentUser(null);
    setIsLateShift(null);
  };

  // Filter Leads based on User Role, Timezone, and Tab
  const getFilteredLeads = () => {
    if (!currentUser) return [];

    let filtered = leads;

    // 1. Tab Filter
    filtered = filtered.filter(l => l.status === activeTab);

    // 2. Timezone Filter (Only for Fresh/NoAnswer generally)
    if (activeTab === LeadStatus.COLD || activeTab === LeadStatus.NO_ANSWER) {
      if (isLateShift) {
        // After 6:30 PM Melb -> Perth leads only (WA)
        filtered = filtered.filter(l => l.state === 'WA');
      } else {
        // Before 6:30 PM Melb -> Melbourne leads only (VIC)
        filtered = filtered.filter(l => l.state === 'VIC');
      }
    }

    // 3. Special Sorting Logic (No Answer - Oldest first)
    if (activeTab === LeadStatus.NO_ANSWER) {
        // Sort by oldest call first to retry
        filtered = filtered.sort((a, b) => {
            const timeA = a.lastInteraction?.timestamp ? new Date(a.lastInteraction.timestamp).getTime() : 0;
            const timeB = b.lastInteraction?.timestamp ? new Date(b.lastInteraction.timestamp).getTime() : 0;
            return timeA - timeB; // Ascending: Oldest calls first
        });
    }

    // 4. Randomized Order for COLD Leads (Per User)
    if (currentUser.role === UserRole.CALLER && activeTab === LeadStatus.COLD) {
        filtered = filtered.sort((a, b) => {
            // Deterministic hash based on Lead ID + User ID to ensure 
            // 1. Different order for each user
            // 2. Stable order for the same user (doesn't jump around on re-render)
            const hash = (s: string) => {
                let h = 0xdeadbeef;
                for(let i=0; i<s.length; i++) {
                    h = Math.imul(h ^ s.charCodeAt(i), 2654435761);
                }
                return ((h ^ h >>> 16) >>> 0);
            }
            const scoreA = hash(a.id + currentUser.id);
            const scoreB = hash(b.id + currentUser.id);
            return scoreA - scoreB;
        });
    }

    return filtered;
  };

  // --- Admin Views ---
  const AdminDashboard = () => {
      const [view, setView] = useState<'STATS' | 'USERS' | 'DEMOS' | 'LEADS' | 'BAD_LEADS' | 'REVIEWS' | 'LEADERBOARD'>('STATS');
      const [showUpload, setShowUpload] = useState(false);
      const [uploadRegion, setUploadRegion] = useState<'VIC' | 'WA'>('VIC');

      // Upload State
      const [dragActive, setDragActive] = useState(false);
      const [selectedFile, setSelectedFile] = useState<File | null>(null);
      const inputRef = useRef<HTMLInputElement>(null);

      // User Management State
      const [isUserModalOpen, setIsUserModalOpen] = useState(false);
      const [editingUser, setEditingUser] = useState<User | null>(null);
      const [formName, setFormName] = useState('');
      const [formPass, setFormPass] = useState('');
      // Private removed

      const totalDemos = users.reduce((acc, u) => acc + u.stats.demosBookedTotal, 0);
      const totalCommissions = users.reduce((acc, u) => acc + u.stats.commissionEarned, 0);

      const openCreateUser = () => {
          setEditingUser(null);
          setFormName('');
          setFormPass('');
          setIsUserModalOpen(true);
      }

      const openEditUser = (u: User) => {
          setEditingUser(u);
          setFormName(u.username);
          setFormPass(u.password || '');
          setIsUserModalOpen(true);
      }

      const handleSaveUser = () => {
          if (!formName) return alert("Username required");
          
          if (editingUser) {
              const updated = { ...editingUser, username: formName, password: formPass };
              dataService.updateUser(updated);
          } else {
              dataService.createUser(formName, formPass);
          }
          refreshData();
          setIsUserModalOpen(false);
      }

      const handleDeleteUser = (id: string) => {
          if(confirm("Are you sure? This will delete the account and stats.")) {
              dataService.deleteUser(id);
              refreshData();
          }
      }

      // Drag and Drop Handlers
      const handleDrag = (e: React.DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          if (e.type === "dragenter" || e.type === "dragover") {
              setDragActive(true);
          } else if (e.type === "dragleave") {
              setDragActive(false);
          }
      };

      const handleDrop = (e: React.DragEvent) => {
          e.preventDefault();
          e.stopPropagation();
          setDragActive(false);
          if (e.dataTransfer.files && e.dataTransfer.files[0]) {
              setSelectedFile(e.dataTransfer.files[0]);
          }
      };

      const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
          e.preventDefault();
          if (e.target.files && e.target.files[0]) {
              setSelectedFile(e.target.files[0]);
          }
      };

      const onButtonClick = () => {
          inputRef.current?.click();
      };

      const handleCSVUpload = async () => {
        let processedData: Partial<Lead>[] = [];

        if (selectedFile) {
            // Client-side CSV Parsing
            try {
                const text = await selectedFile.text();
                // Simple parser splitting by new line and comma
                const rows = text.split('\n').map(r => r.split(','));
                
                if (rows.length < 2) {
                    alert("File appears empty or invalid.");
                    return;
                }

                const headers = rows[0].map(h => h.toLowerCase().trim().replace(/['"]+/g, ''));
                const dataRows = rows.slice(1).filter(r => r.length > 1);

                processedData = dataRows.map(row => {
                    const getValue = (keys: string[]) => {
                        const index = headers.findIndex(h => keys.some(k => h.includes(k)));
                        if (index > -1) return row[index]?.replace(/^"|"$/g, '').trim();
                        return '';
                    };

                    const reviewsStr = getValue(['review']);
                    const ratingStr = getValue(['score', 'rating']);

                    return {
                        businessName: getValue(['name', 'title', 'business']) || 'Unknown Business',
                        phone: getValue(['phone', 'mobile', 'contact']),
                        website: getValue(['web', 'site']),
                        gmbUrl: getValue(['gmb', 'maps', 'url']),
                        suburb: getValue(['city', 'suburb']) || (uploadRegion === 'WA' ? 'Perth' : 'Melbourne'),
                        state: uploadRegion, // Force state based on selector if not explicit
                        assignedTo: undefined, // Explicitly undefined for pool
                        googleProfile: {
                            rating: parseFloat(ratingStr) || 0,
                            reviews: parseInt(reviewsStr) || 0,
                            category: getValue(['category', 'niche']) || 'Business'
                        }
                    };
                });
                alert(`Parsed ${processedData.length} rows from ${selectedFile.name}`);

            } catch (err) {
                console.error(err);
                alert("Failed to parse file.");
                return;
            }
        } else {
            // Use Mock Data if no file selected (for demo/testing rules)
             processedData = [
                {
                    businessName: `Great ${uploadRegion} Plumbers`,
                    phone: uploadRegion === 'WA' ? '0400 123 456' : '03 9000 0000',
                    suburb: uploadRegion === 'WA' ? 'Perth' : 'Richmond',
                    state: uploadRegion,
                    website: 'https://example.com',
                    gmbUrl: 'https://google.com/maps',
                    assignedTo: undefined,
                    googleProfile: { rating: 4.5, reviews: 50, category: 'Plumber' }
                },
                {
                    businessName: `Elite ${uploadRegion} Electricians`,
                    phone: '+61400999888',
                    suburb: uploadRegion === 'WA' ? 'Fremantle' : 'Fitzroy',
                    state: uploadRegion,
                    website: 'https://example.com',
                    gmbUrl: 'https://google.com/maps',
                    assignedTo: undefined,
                    googleProfile: { rating: 3.8, reviews: 15, category: 'Electrician' }
                }
            ];
            alert("No file selected. Using Mock Data.");
        }

        dataService.uploadLeads(processedData);
        refreshData();
        setShowUpload(false);
        setSelectedFile(null);
      };

      return (
          <div className="p-6 max-w-7xl mx-auto">
              {/* Stats Overview */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                      <div className="text-sm text-slate-500 uppercase font-bold">Total Demos</div>
                      <div className="text-3xl font-bold text-slate-900">{totalDemos}</div>
                  </div>
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                      <div className="text-sm text-slate-500 uppercase font-bold">Total Commission</div>
                      <div className="text-3xl font-bold text-green-600">${totalCommissions.toLocaleString()}</div>
                  </div>
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                      <div className="text-sm text-slate-500 uppercase font-bold">Active Callers</div>
                      <div className="text-3xl font-bold text-blue-600">{users.filter(u => u.role === UserRole.CALLER).length}</div>
                  </div>
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                      <div className="text-sm text-slate-500 uppercase font-bold">System Status</div>
                      <div className="text-xl font-bold text-purple-600">Active</div>
                  </div>
              </div>

              {/* Navigation */}
              <div className="flex space-x-4 mb-6 flex-wrap gap-y-2">
                  <button onClick={() => setView('STATS')} className={`px-4 py-2 rounded font-medium ${view === 'STATS' ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'}`}>Global Stats</button>
                  <button onClick={() => setView('DEMOS')} className={`px-4 py-2 rounded font-medium ${view === 'DEMOS' ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'}`}>Demo Queue ({demos.filter(d => d.status === 'PENDING').length})</button>
                  <button onClick={() => setView('USERS')} className={`px-4 py-2 rounded font-medium ${view === 'USERS' ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'}`}>Manage Users</button>
                  <button onClick={() => setView('LEADS')} className={`px-4 py-2 rounded font-medium ${view === 'LEADS' ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'}`}>Lead Upload</button>
                  <button onClick={() => setView('REVIEWS')} className={`px-4 py-2 rounded font-medium flex items-center gap-2 ${view === 'REVIEWS' ? 'bg-slate-800 text-white' : 'bg-white text-slate-600'}`}>
                      <Mic size={16}/> Call Reviews
                  </button>
                  <button onClick={() => setView('LEADERBOARD')} className={`px-4 py-2 rounded font-medium flex items-center gap-2 ${view === 'LEADERBOARD' ? 'bg-yellow-400 text-slate-900 font-bold' : 'bg-white text-slate-600'}`}>
                      <BarChart2 size={16}/> Leaderboard
                  </button>
                  <button onClick={() => setView('BAD_LEADS')} className={`px-4 py-2 rounded font-medium flex items-center gap-2 ${view === 'BAD_LEADS' ? 'bg-red-800 text-white' : 'bg-white text-red-600 border border-red-200'}`}>
                      <AlertTriangle size={16}/> Bad Leads ({leads.filter(l => l.status === LeadStatus.BAD_DATA).length})
                  </button>
              </div>

              {/* View: Global Stats */}
              {view === 'STATS' && (
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200 h-96">
                      <h3 className="font-bold text-lg mb-4">Caller Performance (Total Demos)</h3>
                       <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={users.filter(u => u.role === UserRole.CALLER)}>
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis dataKey="username" />
                          <YAxis />
                          <Tooltip />
                          <Bar dataKey="stats.demosBookedTotal" fill="#0ea5e9" />
                        </BarChart>
                      </ResponsiveContainer>
                  </div>
              )}

              {/* View: Demo Management */}
              {view === 'DEMOS' && (
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                      <table className="w-full text-left">
                          <thead>
                              <tr className="border-b">
                                  <th className="p-3">Business</th>
                                  <th className="p-3">Caller</th>
                                  <th className="p-3">Booked At</th>
                                  <th className="p-3">Status</th>
                                  <th className="p-3">Action</th>
                              </tr>
                          </thead>
                          <tbody>
                              {demos.map(demo => (
                                  <tr key={demo.id} className="border-b hover:bg-gray-50">
                                      <td className="p-3 font-medium">{demo.leadName}</td>
                                      <td className="p-3">{demo.callerName}</td>
                                      <td className="p-3 text-sm text-slate-500">{new Date(demo.bookedAt).toLocaleDateString()}</td>
                                      <td className="p-3">
                                          <span className={`px-2 py-1 rounded text-xs font-bold ${
                                              demo.status === 'PENDING' ? 'bg-yellow-100 text-yellow-800' :
                                              demo.status === 'CLOSED_WON' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                                          }`}>{demo.status}</span>
                                      </td>
                                      <td className="p-3 flex space-x-2">
                                          {demo.status === 'PENDING' && (
                                              <>
                                                  <button onClick={() => { dataService.updateDemoStatus(demo.id, 'CLOSED_WON'); refreshData(); }} className="p-1 text-green-600 hover:bg-green-50 rounded"><Check size={18} /></button>
                                                  <button onClick={() => { dataService.updateDemoStatus(demo.id, 'CLOSED_LOST'); refreshData(); }} className="p-1 text-red-600 hover:bg-red-50 rounded"><X size={18} /></button>
                                              </>
                                          )}
                                      </td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </div>
              )}

              {/* View: Call Reviews */}
              {view === 'REVIEWS' && (
                <div className="space-y-4">
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                    <h3 className="font-bold text-lg mb-4">Recorded Call Transcripts</h3>
                    <div className="space-y-4">
                      {leads
                        .flatMap(l => l.history.map(h => ({ ...h, leadName: l.businessName, leadId: l.id })))
                        .filter(h => h.transcript || h.recordingUrl)
                        .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                        .map(log => (
                          <div key={log.id} className="border rounded-lg p-4 bg-slate-50">
                             <div className="flex justify-between items-start mb-2">
                                <div>
                                    <span className="font-bold text-lg text-slate-800">{log.leadName}</span>
                                    <div className="text-sm text-slate-500">Caller: {log.callerName} | {new Date(log.timestamp).toLocaleString()}</div>
                                </div>
                                <span className="font-bold text-sm px-2 py-1 bg-white border rounded">{log.outcome}</span>
                             </div>
                             
                             {log.recordingUrl && (
                               <div className="mb-3">
                                 <audio controls src={log.recordingUrl} className="w-full h-8" />
                               </div>
                             )}

                             {log.transcript && (
                               <div className="bg-white p-3 rounded border text-sm text-slate-600 font-mono whitespace-pre-wrap">
                                 {log.transcript}
                               </div>
                             )}
                          </div>
                        ))
                      }
                      {leads.flatMap(l => l.history.filter(h => h.transcript)).length === 0 && (
                          <div className="text-slate-500 text-center py-8">No recordings found.</div>
                      )}
                    </div>
                  </div>
                </div>
              )}

               {/* View: Leaderboard */}
               {view === 'LEADERBOARD' && (
                  <div className="p-2">
                    <FullLeaderboard users={users} currentUser={currentUser!} leads={leads} />
                  </div>
              )}

              {/* View: User Management */}
              {view === 'USERS' && (
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                      <div className="flex justify-between mb-4">
                          <h3 className="font-bold text-lg">System Users</h3>
                          <button onClick={openCreateUser} className="flex items-center space-x-2 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
                              <UserPlus size={16} /> <span>Create User</span>
                          </button>
                      </div>
                      <table className="w-full text-left">
                          <thead className="bg-slate-50">
                              <tr>
                                  <th className="p-3">Username</th>
                                  <th className="p-3">Role</th>
                                  <th className="p-3">Performance</th>
                                  <th className="p-3 text-right">Actions</th>
                              </tr>
                          </thead>
                          <tbody>
                              {users.map(u => (
                                  <tr key={u.id} className="border-b hover:bg-slate-50">
                                      <td className="p-3 font-medium">{u.username}</td>
                                      <td className="p-3">
                                          <span className={`text-xs px-2 py-1 rounded font-bold ${u.role === UserRole.ADMIN ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}`}>{u.role}</span>
                                      </td>
                                      <td className="p-3 text-sm">
                                          {u.role === UserRole.CALLER && (
                                              <span>{u.stats.demosBookedTotal} Demos / ${u.stats.commissionEarned}</span>
                                          )}
                                      </td>
                                      <td className="p-3 text-right space-x-2">
                                          <button onClick={() => openEditUser(u)} className="p-2 text-slate-500 hover:bg-slate-200 rounded"><Edit2 size={16} /></button>
                                          {u.username !== 'Autifo' && (
                                              <button onClick={() => handleDeleteUser(u.id)} className="p-2 text-red-500 hover:bg-red-100 rounded"><Trash2 size={16} /></button>
                                          )}
                                      </td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </div>
              )}
                
              {/* View: Lead Upload */}
              {view === 'LEADS' && (
                  <div className="bg-white p-6 rounded-xl shadow border border-slate-200">
                      <div className="flex flex-col items-center justify-center py-12 text-center">
                          <h3 className="text-xl font-bold mb-2">Import Lead CSV</h3>
                          <p className="text-slate-500 mb-6 max-w-md">Upload CSV files containing Business Name, Phone Number, Website, and GMB details to populate caller lists.</p>
                          <button onClick={() => setShowUpload(true)} className="flex items-center space-x-2 bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 font-bold text-lg shadow-lg">
                              <Upload size={20} /> <span>Upload CSV</span>
                          </button>
                      </div>
                      
                      <div className="mt-8">
                          <h4 className="font-bold border-b pb-2 mb-4">Current Database Stats</h4>
                          <div className="grid grid-cols-4 gap-4 text-center">
                              <div className="bg-slate-50 p-3 rounded">
                                  <div className="text-2xl font-bold">{leads.length}</div>
                                  <div className="text-xs uppercase text-slate-500">Total Leads</div>
                              </div>
                              <div className="bg-slate-50 p-3 rounded">
                                  <div className="text-2xl font-bold">{leads.filter(l => l.status === 'COLD').length}</div>
                                  <div className="text-xs uppercase text-slate-500">Fresh</div>
                              </div>
                              <div className="bg-slate-50 p-3 rounded">
                                  <div className="text-2xl font-bold">{leads.filter(l => l.status === 'WARM').length}</div>
                                  <div className="text-xs uppercase text-slate-500">Booked</div>
                              </div>
                               <div className="bg-slate-50 p-3 rounded">
                                  <div className="text-2xl font-bold">{leads.filter(l => l.status === 'BAD_DATA').length}</div>
                                  <div className="text-xs uppercase text-slate-500 text-red-500">Filtered Out</div>
                              </div>
                          </div>
                      </div>
                  </div>
              )}

              {/* View: Bad Leads */}
              {view === 'BAD_LEADS' && (
                  <div className="bg-white p-6 rounded-xl shadow border border-red-200">
                      <h3 className="font-bold text-lg mb-4 text-red-800 flex items-center">
                          <AlertTriangle className="mr-2"/> Invalid Data (Hidden from Callers)
                      </h3>
                      <p className="text-sm text-slate-500 mb-4">These leads were filtered out due to invalid phone numbers (1300/1800), review counts outside the 8-100 range, or duplicate entries.</p>
                      
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-red-50 text-red-900">
                                <tr>
                                    <th className="p-3">Business</th>
                                    <th className="p-3">Phone</th>
                                    <th className="p-3">Reviews</th>
                                    <th className="p-3">Issue</th>
                                </tr>
                            </thead>
                            <tbody>
                                {leads.filter(l => l.status === LeadStatus.BAD_DATA).map(lead => (
                                    <tr key={lead.id} className="border-b hover:bg-red-50">
                                        <td className="p-3 font-medium">{lead.businessName}</td>
                                        <td className="p-3 font-mono text-slate-600">{lead.phone}</td>
                                        <td className="p-3">{lead.googleProfile.reviews}</td>
                                        <td className="p-3 text-red-600 italic">
                                            {lead.statusReason || ((lead.phone.startsWith('13') || lead.phone.startsWith('18')) ? 'Toll-Free Number' : 'Review Count Range')}
                                        </td>
                                    </tr>
                                ))}
                                {leads.filter(l => l.status === LeadStatus.BAD_DATA).length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="p-8 text-center text-slate-400">No bad leads found.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                      </div>
                  </div>
              )}

            {/* User Management Modal */}
            {isUserModalOpen && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white p-6 rounded-lg w-96">
                        <h3 className="text-lg font-bold mb-4">{editingUser ? 'Edit User' : 'Create User'}</h3>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium mb-1">Username</label>
                                <input type="text" value={formName} onChange={e => setFormName(e.target.value)} className="w-full p-2 border rounded" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-1">Password</label>
                                <input type="text" value={formPass} onChange={e => setFormPass(e.target.value)} className="w-full p-2 border rounded" placeholder="Enter new password" />
                            </div>
                        </div>
                        <div className="flex justify-end space-x-2 mt-6">
                            <button onClick={() => setIsUserModalOpen(false)} className="px-4 py-2 text-slate-600">Cancel</button>
                            <button onClick={handleSaveUser} className="px-4 py-2 bg-blue-600 text-white rounded">Save User</button>
                        </div>
                    </div>
                </div>
            )}

            {/* Lead Upload Modal */}
            {showUpload && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white p-6 rounded-lg w-96">
                        <h3 className="text-lg font-bold mb-4">Upload CSV</h3>
                        
                        <div className="mb-4">
                            <label className="block text-sm font-medium mb-2">Select Lead Region:</label>
                            <div className="flex space-x-4">
                                <button 
                                    onClick={() => setUploadRegion('VIC')}
                                    className={`flex-1 py-2 rounded border ${uploadRegion === 'VIC' ? 'bg-blue-100 border-blue-500 text-blue-800 font-bold' : 'bg-white border-slate-300'}`}
                                >
                                    Melbourne
                                </button>
                                <button 
                                    onClick={() => setUploadRegion('WA')}
                                    className={`flex-1 py-2 rounded border ${uploadRegion === 'WA' ? 'bg-indigo-100 border-indigo-500 text-indigo-800 font-bold' : 'bg-white border-slate-300'}`}
                                >
                                    Perth
                                </button>
                            </div>
                        </div>

                        <div 
                            className={`border-2 border-dashed rounded-lg p-8 text-center mb-4 transition-colors cursor-pointer
                                ${dragActive ? 'border-blue-500 bg-blue-50' : 'border-slate-300 hover:bg-slate-50'}
                            `}
                            onDragEnter={handleDrag}
                            onDragLeave={handleDrag}
                            onDragOver={handleDrag}
                            onDrop={handleDrop}
                            onClick={onButtonClick}
                        >
                            <input
                                ref={inputRef}
                                type="file"
                                className="hidden"
                                accept=".csv"
                                onChange={handleChange}
                            />
                            {selectedFile ? (
                                <div className="text-blue-600 font-medium flex items-center justify-center">
                                    <FileText className="mr-2" /> {selectedFile.name}
                                </div>
                            ) : (
                                <div className="text-slate-500">
                                    <p className="font-bold mb-1">{dragActive ? "Drop file here" : "Click or Drag to Upload"}</p>
                                    <div className="text-xs text-slate-400 mt-2">(Columns: Name, Phone, Website, GMB, City, Reviews, Category)</div>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end space-x-2">
                            <button onClick={() => { setShowUpload(false); setSelectedFile(null); }} className="px-4 py-2 text-slate-600">Cancel</button>
                            <button onClick={handleCSVUpload} className="px-4 py-2 bg-blue-600 text-white rounded">
                                {selectedFile ? 'Process File' : 'Use Mock Data'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
          </div>
      );
  };

  // --- Caller Views ---
  const CallerDashboard = () => {
      const filteredLeads = getFilteredLeads();
      const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
      // New State for internal Caller Tab view (LIST vs LEADERBOARD)
      const [callerView, setCallerView] = useState<'LIST' | 'LEADERBOARD'>('LIST');

      // Select first lead automatically if none selected, or ensure selection is valid
      useEffect(() => {
        if (callerView === 'LIST' && (!selectedLeadId && filteredLeads.length > 0)) {
            setSelectedLeadId(filteredLeads[0].id);
        } else if (callerView === 'LIST' && selectedLeadId && !filteredLeads.find(l => l.id === selectedLeadId) && filteredLeads.length > 0) {
            setSelectedLeadId(filteredLeads[0].id);
        }
      }, [activeTab, filteredLeads.length, refreshTrigger, callerView]);

      const selectedLead = leads.find(l => l.id === selectedLeadId);

      return (
          <div className="h-full flex flex-col">
              {/* Caller Navbar / Sub-nav */}
              <div className="bg-white border-b px-4 py-2 flex space-x-4 shadow-sm z-10">
                  <button onClick={() => setCallerView('LIST')} className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm font-bold transition ${callerView === 'LIST' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:bg-slate-100'}`}>
                      <List size={16} /> <span>Lead List</span>
                  </button>
                  <button onClick={() => setCallerView('LEADERBOARD')} className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm font-bold transition ${callerView === 'LEADERBOARD' ? 'bg-yellow-400 text-slate-900' : 'text-slate-600 hover:bg-slate-100'}`}>
                      <BarChart2 size={16} /> <span>Competitive Leaderboard</span>
                  </button>
              </div>

              {callerView === 'LEADERBOARD' ? (
                  <div className="p-4 md:p-6 max-w-7xl mx-auto w-full overflow-y-auto">
                      <FullLeaderboard users={users} currentUser={currentUser!} leads={leads} />
                  </div>
              ) : (
                  <div className="flex-1 overflow-hidden p-4 md:p-6 max-w-full mx-auto flex flex-col md:flex-row gap-6">
                      {/* Left Column: List View (Master) */}
                      <div className="w-full md:w-96 flex flex-col h-full bg-white rounded-xl shadow border border-slate-200 overflow-hidden shrink-0">
                          {/* Tabs */}
                          <div className="grid grid-cols-3 border-b overflow-x-auto">
                                {[LeadStatus.COLD, LeadStatus.NO_ANSWER, LeadStatus.WARM, LeadStatus.NOT_INTERESTED, LeadStatus.DISQUALIFIED, LeadStatus.BAD_DATA].map(status => {
                                    const count = leads.filter(l => l.status === status).length;
                                    
                                    return (
                                        <button 
                                            key={status}
                                            onClick={() => setActiveTab(status)}
                                            className={`p-2 text-center text-[10px] md:text-xs font-bold border-b-2 transition hover:bg-slate-50 min-w-[80px]
                                                ${activeTab === status ? 
                                                    'border-blue-500 text-blue-600 bg-blue-50'
                                                    : 'border-transparent text-slate-500'
                                                }
                                            `}
                                        >
                                            <div className="uppercase truncate">{status.replace('_', ' ')}</div>
                                            <div className="text-sm">{count}</div>
                                        </button>
                                    )
                                })}
                          </div>

                          {/* Scrollable List */}
                          <div className="flex-1 overflow-y-auto">
                                {filteredLeads.length === 0 ? (
                                    <div className="p-8 text-center text-slate-400">No leads in this list</div>
                                ) : (
                                    filteredLeads.map(lead => (
                                        <div 
                                            key={lead.id}
                                            onClick={() => setSelectedLeadId(lead.id)}
                                            className={`p-4 border-b cursor-pointer transition hover:bg-slate-50 ${selectedLeadId === lead.id ? 'bg-blue-50 border-l-4 border-l-blue-500' : ''}`}
                                        >
                                            <div className="font-bold text-slate-800 text-sm truncate">{lead.businessName}</div>
                                            <div className="flex justify-between items-center mt-1">
                                                <div className="text-xs text-slate-500">{lead.suburb}</div>
                                                <div className="text-xs font-mono text-slate-400">{lead.googleProfile.reviews} revs</div>
                                            </div>
                                            
                                            <div className="flex flex-wrap gap-1 mt-2">
                                                {/* Assignment Tag */}
                                                {lead.assignedTo && (
                                                    <div className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded w-fit flex items-center border border-indigo-100">
                                                        <span className="mr-1">👤</span> {users.find(u => u.id === lead.assignedTo)?.username}
                                                    </div>
                                                )}

                                                {/* Status/Outcome Tag */}
                                                {lead.lastInteraction && (
                                                    <div className="text-[10px] text-amber-600 bg-amber-50 px-2 py-0.5 rounded w-fit border border-amber-100">
                                                        {lead.lastInteraction.outcome}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                )}
                          </div>
                      </div>

                      {/* Middle Column: Detail View (Lead Card) */}
                      <div className="flex-1 h-full min-h-[500px]">
                          {selectedLead ? (
                              <LeadCard 
                                key={selectedLead.id} 
                                lead={selectedLead} 
                                currentUser={currentUser!}
                                onUpdate={refreshData}
                              />
                          ) : (
                              <div className="h-full flex items-center justify-center bg-white rounded-xl border border-dashed border-slate-300 text-slate-400">
                                  Select a lead to start calling
                              </div>
                          )}
                      </div>

                      {/* Right Column: Leaderboard Widget & Stats (Hidden on small screens) */}
                      <div className="hidden lg:block w-80 space-y-6 h-full overflow-y-auto shrink-0">
                          <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                              <h3 className="font-bold text-slate-800 mb-4">My Performance</h3>
                              <div className="space-y-3">
                                  <div className="flex justify-between text-sm">
                                      <span className="text-slate-500">Commission Earned</span>
                                      <span className="font-bold text-green-600">${currentUser?.stats.commissionEarned}</span>
                                  </div>
                                  <div className="flex justify-between text-sm">
                                      <span className="text-slate-500">Deals Closed</span>
                                      <span className="font-bold text-slate-800">{currentUser?.stats.dealsClosed}</span>
                                  </div>
                                  <div className="h-px bg-slate-100 my-2"></div>
                                  <div className="text-xs text-slate-400 italic text-center">
                                      Check "Competitive Leaderboard" for full stats!
                                  </div>
                              </div>
                          </div>
                          <LeaderboardWidget users={users} currentUser={currentUser!} />
                      </div>
                  </div>
              )}
          </div>
      );
  };


  // --- Routing ---
  if (!currentUser) {
    return <LoginScreen onLogin={setCurrentUser} />;
  }

  // Only ask for Time Zone if NOT Admin
  if (currentUser.role !== UserRole.ADMIN && isLateShift === null) {
      return <TimeZoneModal onSelect={setIsLateShift} />;
  }

  return (
    <div className="min-h-screen bg-slate-100 pb-12 overflow-hidden flex flex-col">
      {/* Top Navbar */}
      <nav className="bg-white border-b border-slate-200 sticky top-0 z-30 h-16 shrink-0">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-full">
          <div className="flex justify-between items-center h-full">
            <div className="flex items-center">
              <span className="text-2xl font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
                  Autifo
              </span>
              <span className="ml-2 text-xs bg-slate-100 px-2 py-1 rounded text-slate-500">
                  {currentUser.role === UserRole.ADMIN ? 'SUPER ADMIN' : 'CALLER'}
              </span>
            </div>
            <div className="flex items-center space-x-4">
              <div className="text-right hidden sm:block">
                  <div className="text-sm font-bold text-slate-800">{currentUser.username}</div>
                  <div className="text-xs text-slate-500">{currentUser.role === UserRole.ADMIN ? 'Management Mode' : (isLateShift ? '🌙 Late Shift' : '☀️ Day Shift')}</div>
              </div>
              <button onClick={handleLogout} className="p-2 text-slate-500 hover:text-red-600 transition">
                  <LogOut size={20} />
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="flex-1 overflow-hidden h-full">
        {currentUser.role === UserRole.ADMIN ? <AdminDashboard /> : <CallerDashboard />}
      </main>
    </div>
  );
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);