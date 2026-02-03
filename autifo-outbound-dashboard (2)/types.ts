export enum UserRole {
  ADMIN = 'ADMIN',
  CALLER = 'CALLER'
}

export enum LeadStatus {
  COLD = 'COLD', // Fresh, never called
  NO_ANSWER = 'NO_ANSWER', // Called, no pickup
  WARM = 'WARM', // Demo Booked
  NOT_INTERESTED = 'NOT_INTERESTED',
  DISQUALIFIED = 'DISQUALIFIED', // Failed pre-qualification
  BAD_DATA = 'BAD_DATA' // Filtered out by upload rules or duplicates
}

export enum CallOutcome {
  NO_ANSWER = 'NO_ANSWER',
  GATEKEEPER = 'GATEKEEPER',
  NOT_DECISION_MAKER = 'NOT_DECISION_MAKER',
  NOT_INTERESTED = 'NOT_INTERESTED',
  CALLBACK = 'CALLBACK',
  DEMO_BOOKED = 'DEMO_BOOKED'
}

export enum PreCallStatus {
  GOOD = 'GOOD',
  TOO_MANY_REVIEWS = 'TOO_MANY_REVIEWS',
  NOT_ENOUGH_REVIEWS = 'NOT_ENOUGH_REVIEWS',
  WRONG_NICHE = 'WRONG_NICHE'
}

export interface User {
  id: string;
  username: string;
  password?: string; // Added for management
  role: UserRole;
  // isPrivate removed - all public now
  stats: {
    demosBookedToday: number;
    demosBookedTotal: number;
    dealsClosed: number;
    commissionEarned: number;
  };
}

export interface CallLog {
  id: string;
  timestamp: string;
  callerId: string;
  callerName: string;
  outcome: CallOutcome;
  notes: string;
  durationSeconds: number;
  recordingUrl?: string; // Blob URL
  transcript?: string; // Text content
}

export interface GoogleProfile {
  rating: number;
  reviews: number;
  category: string;
}

export interface Lead {
  id: string;
  businessName: string; // Title
  phone: string;
  suburb: string; // City
  state: string; // 'VIC' | 'WA' | other
  website?: string;
  gmbUrl?: string; // URL (GMB)
  assignedTo?: string; // userId
  status: LeadStatus;
  statusReason?: string; // Reason for BAD_DATA
  googleProfile: GoogleProfile;
  qualification?: {
    websiteExists: boolean;
    reviewsChecked: boolean;
    correctNiche: boolean;
    status: PreCallStatus;
  };
  lastInteraction?: {
    callerName: string;
    timestamp: string;
    outcome: CallOutcome;
  };
  history: CallLog[];
  nextCallback?: string;
}

export interface Demo {
  id: string;
  leadId: string;
  leadName: string;
  callerId: string;
  callerName: string;
  bookedAt: string;
  status: 'PENDING' | 'CLOSED_WON' | 'CLOSED_LOST';
}

export interface AppState {
  currentUser: User | null;
  users: User[];
  leads: Lead[];
  demos: Demo[];
  isLateShift: boolean; // True = After 6:30 PM (Perth Only)
}