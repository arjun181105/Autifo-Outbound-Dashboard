import { User, Lead, Demo, UserRole, LeadStatus, CallOutcome, PreCallStatus, CallLog } from '../types';

const STORAGE_KEY = 'autifo_db_v7';

// Initial Mock Data
const INITIAL_USERS: User[] = [
  {
    id: 'admin-1',
    username: 'Autifo',
    password: '123',
    role: UserRole.ADMIN,
    stats: { demosBookedToday: 0, demosBookedTotal: 0, dealsClosed: 0, commissionEarned: 0 }
  },
  {
    id: 'caller-3',
    username: 'SID',
    password: '123',
    role: UserRole.CALLER,
    stats: { demosBookedToday: 0, demosBookedTotal: 0, dealsClosed: 0, commissionEarned: 0 }
  },
  {
    id: 'caller-4',
    username: 'VANSH',
    password: '123',
    role: UserRole.CALLER,
    stats: { demosBookedToday: 0, demosBookedTotal: 0, dealsClosed: 0, commissionEarned: 0 }
  },
  {
    id: 'caller-5',
    username: 'JAY',
    password: '123',
    role: UserRole.CALLER,
    stats: { demosBookedToday: 0, demosBookedTotal: 0, dealsClosed: 0, commissionEarned: 0 }
  }
];

// Leads start empty - Admin must upload CSV
const INITIAL_LEADS: Lead[] = [];

// Helper to save state
const saveState = (users: User[], leads: Lead[], demos: Demo[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ users, leads, demos }));
};

// Helper to load state
const loadState = () => {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) {
    return JSON.parse(stored);
  }
  return { users: INITIAL_USERS, leads: INITIAL_LEADS, demos: [] };
};

export const dataService = {
  getUsers: (): User[] => loadState().users,
  
  getLeads: (): Lead[] => loadState().leads,
  
  getDemos: (): Demo[] => loadState().demos,

  createUser: (username: string, password?: string) => {
    const { users, leads, demos } = loadState();
    const newUser: User = {
      id: `user-${Date.now()}`,
      username,
      password: password || '123',
      role: UserRole.CALLER,
      stats: { demosBookedToday: 0, demosBookedTotal: 0, dealsClosed: 0, commissionEarned: 0 }
    };
    saveState([...users, newUser], leads, demos);
    return newUser;
  },

  deleteUser: (id: string) => {
    const { users, leads, demos } = loadState();
    saveState(users.filter((u: User) => u.id !== id), leads, demos);
  },

  updateUser: (updatedUser: User) => {
    const { users, leads, demos } = loadState();
    const newUsers = users.map((u: User) => u.id === updatedUser.id ? updatedUser : u);
    saveState(newUsers, leads, demos);
  },

  // Accepts raw CSV-like structure mapped to partial Lead
  uploadLeads: (newLeadsData: Partial<Lead>[]) => {
    const { users, leads, demos } = loadState();
    
    // Create a Set of existing phone numbers for O(1) duplicate lookup
    const existingPhones = new Set(leads.map(l => l.phone.replace(/[^0-9]/g, '')));
    const existingNames = new Set(leads.map(l => l.businessName.toLowerCase().trim()));

    const processedLeads: Lead[] = newLeadsData.map((l, i) => {
        const phoneClean = (l.phone || '').replace(/[^0-9+]/g, '');
        const phoneDigits = (l.phone || '').replace(/[^0-9]/g, '');
        const reviews = l.googleProfile?.reviews || 0;
        
        let status = LeadStatus.COLD;
        let reason = '';
        
        // 1. Duplicate Check
        if (existingPhones.has(phoneDigits)) {
            status = LeadStatus.BAD_DATA;
            reason = 'Duplicate Phone Number';
        }
        else if (existingNames.has(l.businessName?.toLowerCase().trim() || '')) {
            status = LeadStatus.BAD_DATA;
            reason = 'Duplicate Business Name';
        }

        // 2. Phone Filter (Only run if not already a duplicate)
        if (status === LeadStatus.COLD) {
            // Filter out 1300 or 1800. Keep only +61 3 or +61 4 (or 03/04 equivalents)
            const isTollFree = phoneClean.startsWith('1300') || phoneClean.startsWith('1800') || phoneClean.startsWith('13');
            const isMobileOrVic = 
                phoneClean.startsWith('+613') || 
                phoneClean.startsWith('+614') || 
                phoneClean.startsWith('03') || 
                phoneClean.startsWith('04');

            if (isTollFree || !isMobileOrVic) {
                status = LeadStatus.BAD_DATA;
                reason = 'Invalid Number Format';
            }
        }

        // 3. Reviews Filter (8 - 100)
        if (status === LeadStatus.COLD) {
            if (reviews < 8 || reviews > 100) {
                status = LeadStatus.BAD_DATA;
                reason = 'Review Count Out of Range';
            }
        }

        return {
            ...l,
            id: `lead-new-${Date.now()}-${i}`,
            assignedTo: undefined, // Explicitly undefined: Global Pool
            status: status,
            statusReason: reason,
            history: []
        } as Lead;
    });
    
    saveState(users, [...leads, ...processedLeads], demos);
    return processedLeads.length;
  },

  logCall: (leadId: string, log: Omit<CallLog, 'id'>, nextStatus: LeadStatus) => {
    const { users, leads, demos } = loadState();
    let newDemos = [...demos];
    let newUsers = [...users];

    const updatedLeads = leads.map((lead: Lead) => {
      if (lead.id === leadId) {
        return {
          ...lead,
          status: nextStatus,
          assignedTo: log.callerId, // Claim the lead for the caller
          lastInteraction: {
             callerName: log.callerName,
             timestamp: log.timestamp,
             outcome: log.outcome
          },
          history: [
            { ...log, id: `log-${Date.now()}` },
            ...lead.history
          ]
        };
      }
      return lead;
    });

    // Handle Demo Logic
    if (log.outcome === CallOutcome.DEMO_BOOKED) {
      const lead = leads.find((l: Lead) => l.id === leadId);
      newDemos.push({
        id: `demo-${Date.now()}`,
        leadId,
        leadName: lead?.businessName || 'Unknown',
        callerId: log.callerId,
        callerName: log.callerName,
        bookedAt: new Date().toISOString(),
        status: 'PENDING'
      });

      // Update User Stats (Demos Booked Today)
      newUsers = newUsers.map((u: User) => {
        if (u.id === log.callerId) {
          return {
            ...u,
            stats: {
              ...u.stats,
              demosBookedToday: u.stats.demosBookedToday + 1,
              demosBookedTotal: u.stats.demosBookedTotal + 1
            }
          };
        }
        return u;
      });
    }

    saveState(newUsers, updatedLeads, newDemos);
  },

  updateDemoStatus: (demoId: string, status: 'CLOSED_WON' | 'CLOSED_LOST') => {
    const { users, leads, demos } = loadState();
    let callerIdToReward: string | null = null;

    const updatedDemos = demos.map((d: Demo) => {
      if (d.id === demoId) {
        if (status === 'CLOSED_WON') callerIdToReward = d.callerId;
        return { ...d, status };
      }
      return d;
    });

    let updatedUsers = users;
    if (callerIdToReward && status === 'CLOSED_WON') {
      updatedUsers = users.map((u: User) => {
        if (u.id === callerIdToReward) {
          return {
            ...u,
            stats: {
              ...u.stats,
              dealsClosed: u.stats.dealsClosed + 1,
              commissionEarned: u.stats.commissionEarned + 500 // $500 per deal
            }
          };
        }
        return u;
      });
    }

    saveState(updatedUsers, leads, updatedDemos);
  }
};