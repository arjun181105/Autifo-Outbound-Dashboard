import React, { useMemo } from 'react';
import { User, UserRole, Lead } from '../types';
import { Trophy, Medal, TrendingUp, Phone, Calendar, DollarSign, Crown } from 'lucide-react';

interface LeaderboardProps {
  users: User[];
  currentUser: User;
  leads?: Lead[]; // Optional for widget, required for full view calculation
}

// Helper to calculate call stats from leads history
const getCallStats = (userId: string, leads: Lead[]) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const fortnightAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000).getTime();

    let callsToday = 0;
    let callsFortnight = 0;

    leads.forEach(lead => {
        lead.history.forEach(log => {
            if (log.callerId === userId) {
                const logTime = new Date(log.timestamp).getTime();
                if (logTime >= startOfToday) callsToday++;
                if (logTime >= fortnightAgo) callsFortnight++;
            }
        });
    });

    return { callsToday, callsFortnight };
};

export const LeaderboardWidget: React.FC<LeaderboardProps> = ({ users, currentUser }) => {
  // Filter out Admin (Autifo) from Leaderboard
  const visibleUsers = users.filter(u => u.username !== 'Autifo');

  // Sort by Demos Booked Today
  const sortedUsers = [...visibleUsers].sort((a, b) => b.stats.demosBookedToday - a.stats.demosBookedToday);

  return (
    <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-6">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-bold flex items-center text-slate-800">
            <Trophy className="w-5 h-5 mr-2 text-yellow-500" />
            Today's Top
        </h2>
        <span className="text-xs font-medium bg-blue-50 text-blue-700 px-2 py-1 rounded-full">
            Demos
        </span>
      </div>

      <div className="space-y-4">
        {sortedUsers.slice(0, 5).map((user, index) => (
          <div key={user.id} className={`flex items-center justify-between p-3 rounded-lg ${index === 0 ? 'bg-yellow-50 border border-yellow-100' : 'hover:bg-slate-50'}`}>
            <div className="flex items-center space-x-3">
                <div className={`
                    w-8 h-8 flex items-center justify-center rounded-full font-bold text-sm
                    ${index === 0 ? 'bg-yellow-400 text-white' : ''}
                    ${index === 1 ? 'bg-slate-300 text-slate-700' : ''}
                    ${index === 2 ? 'bg-orange-300 text-white' : ''}
                    ${index > 2 ? 'bg-slate-100 text-slate-500' : ''}
                `}>
                    {index + 1}
                </div>
                <div>
                    <div className="font-semibold text-slate-800 flex items-center">
                        {user.username}
                    </div>
                    {user.id === currentUser.id && <span className="text-xs text-blue-600 font-medium">It's You!</span>}
                </div>
            </div>
            <div className="text-right">
                <div className="text-lg font-bold text-slate-900">{user.stats.demosBookedToday}</div>
                <div className="text-xs text-slate-500">demos</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export const FullLeaderboard: React.FC<LeaderboardProps> = ({ users, currentUser, leads = [] }) => {
    // Filter out Admin
    const competitors = users.filter(u => u.username !== 'Autifo');

    // Enrich users with dynamic stats
    const rankedUsers = useMemo(() => {
        return competitors.map(user => {
            const { callsToday, callsFortnight } = getCallStats(user.id, leads);
            // Calculate a score: (Demos * 100) + Calls Today. (Simple gamification)
            const score = (user.stats.demosBookedTotal * 100) + callsToday;
            return {
                ...user,
                dynamicStats: { callsToday, callsFortnight },
                score
            };
        }).sort((a, b) => b.score - a.score); // Sort by Score
    }, [users, leads]);

    return (
        <div className="space-y-6">
            <div className="bg-gradient-to-r from-slate-900 to-slate-800 rounded-xl p-8 text-white shadow-xl">
                <h2 className="text-3xl font-black mb-2 flex items-center">
                    <Crown className="mr-3 text-yellow-400" /> GLOBAL LEADERBOARD
                </h2>
                <p className="text-slate-400">Rankings based on Demos Booked & Call Volume. Updated Real-time.</p>
            </div>

            <div className="bg-white rounded-xl shadow border border-slate-200 overflow-hidden">
                <table className="w-full text-left">
                    <thead className="bg-slate-50 text-slate-500 text-sm uppercase font-bold">
                        <tr>
                            <th className="p-4 w-16">Rank</th>
                            <th className="p-4">Caller</th>
                            <th className="p-4 text-center">Calls (Today)</th>
                            <th className="p-4 text-center">Calls (14 Days)</th>
                            <th className="p-4 text-center text-blue-600">Demos (Total)</th>
                            <th className="p-4 text-right text-green-600">Commission</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {rankedUsers.map((user, index) => (
                            <tr key={user.id} className={`
                                hover:bg-slate-50 transition 
                                ${user.id === currentUser.id ? 'bg-blue-50/50' : ''}
                            `}>
                                <td className="p-4">
                                    <div className={`
                                        w-8 h-8 flex items-center justify-center rounded-lg font-bold
                                        ${index === 0 ? 'bg-yellow-400 text-white shadow-md' : ''}
                                        ${index === 1 ? 'bg-slate-300 text-slate-700' : ''}
                                        ${index === 2 ? 'bg-orange-300 text-white' : ''}
                                        ${index > 2 ? 'text-slate-400 bg-slate-100' : ''}
                                    `}>
                                        {index + 1}
                                    </div>
                                </td>
                                <td className="p-4">
                                    <div className="font-bold text-lg text-slate-800">{user.username}</div>
                                    <div className="text-xs text-slate-500 font-mono">ID: {user.id.slice(0,6)}</div>
                                </td>
                                <td className="p-4 text-center">
                                    <div className="inline-flex items-center px-3 py-1 rounded-full bg-slate-100 text-slate-700 font-bold">
                                        <Phone size={14} className="mr-2 text-slate-400"/>
                                        {user.dynamicStats.callsToday}
                                    </div>
                                </td>
                                <td className="p-4 text-center">
                                    <div className="font-mono text-slate-600 font-medium">
                                        {user.dynamicStats.callsFortnight}
                                    </div>
                                </td>
                                <td className="p-4 text-center">
                                    <div className="text-xl font-black text-blue-600">
                                        {user.stats.demosBookedTotal}
                                    </div>
                                </td>
                                <td className="p-4 text-right">
                                    <div className="text-green-600 font-bold flex items-center justify-end">
                                        <DollarSign size={16} />
                                        {user.stats.commissionEarned.toLocaleString()}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
                 {/* Stat Cards Highlights */}
                 <div className="bg-yellow-50 border border-yellow-200 p-6 rounded-xl flex items-center justify-between">
                     <div>
                         <div className="text-sm font-bold text-yellow-800 uppercase">Top Dialer (Fortnight)</div>
                         <div className="text-2xl font-black text-slate-900">
                             {rankedUsers.sort((a,b) => b.dynamicStats.callsFortnight - a.dynamicStats.callsFortnight)[0]?.username || 'N/A'}
                         </div>
                     </div>
                     <Phone className="text-yellow-500 h-10 w-10 opacity-50" />
                 </div>

                 <div className="bg-blue-50 border border-blue-200 p-6 rounded-xl flex items-center justify-between">
                     <div>
                         <div className="text-sm font-bold text-blue-800 uppercase">Demo King</div>
                         <div className="text-2xl font-black text-slate-900">
                             {rankedUsers.sort((a,b) => b.stats.demosBookedTotal - a.stats.demosBookedTotal)[0]?.username || 'N/A'}
                         </div>
                     </div>
                     <Crown className="text-blue-500 h-10 w-10 opacity-50" />
                 </div>

                 <div className="bg-green-50 border border-green-200 p-6 rounded-xl flex items-center justify-between">
                     <div>
                         <div className="text-sm font-bold text-green-800 uppercase">Highest Earner</div>
                         <div className="text-2xl font-black text-slate-900">
                             {rankedUsers.sort((a,b) => b.stats.commissionEarned - a.stats.commissionEarned)[0]?.username || 'N/A'}
                         </div>
                     </div>
                     <DollarSign className="text-green-500 h-10 w-10 opacity-50" />
                 </div>
            </div>
        </div>
    );
}