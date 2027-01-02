import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CreditCard,
  Eye,
  Loader2,
  MessageCircle,
  PauseCircle,
  Phone,
  RefreshCw,
  Search,
  Sparkles,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  formatPKR,
  getDaysUntil,
  getMemberDisplayName,
  getTodayStr,
  isExpiringSoon,
  isNewMemberActive,
  isWhatsAppOnCooldown,
} from '../lib/dateUtils';
import { getMemberCard, subscribePendingPayments } from '../services/gymService';
import { Member, MembersDirectoryTab, PendingPayment, UserRole } from '../types/gym';
import { StatusLabel } from '../components/StatusLabel';
import { WhatsAppReminderModal } from '../components/WhatsAppReminderModal';

interface MembersDirectoryPageProps {
  role?: UserRole;
  activeTab: MembersDirectoryTab;
  onTabChange: (tab: MembersDirectoryTab) => void;
  members: Member[];
  loading: boolean;
  expiringSoonDays: number;
  onViewProfile: (memberId: string) => void;
  onMarkExpired: (member: Member) => void;
  onGoToPayments: (memberId?: string) => void;
}

function getRequiredProfileCompletion(m: Member): number {
  let pct = 25; // Details only
  if (m.doorAccess && m.doorAccess !== 'Not Yet') pct += 25; // + Door Access
  if (m.hasIdCard) pct += 25; // + ID Picture
  if (m.profilePicture) pct += 25; // + Profile Picture
  return pct;
}

export function MembersDirectoryPage({
  role = 'admin',
  activeTab,
  onTabChange,
  members,
  loading,
  expiringSoonDays,
  onViewProfile,
  onMarkExpired,
  onGoToPayments,
}: MembersDirectoryPageProps) {
  const todayStr = getTodayStr();
  const [search, setSearch] = useState('');
  const [inactiveSearch, setInactiveSearch] = useState('');
  const [waTarget, setWaTarget] = useState<Member | null>(null);
  const [photoPreview, setPhotoPreview] = useState<{ src: string; name: string } | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [, setWaTick] = useState(0);
  const [pendingPayments, setPendingPayments] = useState<PendingPayment[]>([]);
  const [allMembersSearch, setAllMembersSearch] = useState('');

  useEffect(() => {
    const unsub = subscribePendingPayments(
      (items) => setPendingPayments(items),
      () => {}
    );
    return () => unsub();
  }, []);

  const pendingByMember = useMemo(() => {
    const map = new Map<string, number>();
    pendingPayments.forEach((p) => {
      const amt = Number(p.pendingAmount) || 0;
      if (amt > 0) {
        map.set(p.memberId, (map.get(p.memberId) || 0) + amt);
      }
    });
    return map;
  }, [pendingPayments]);

  // Expired tab: Month Wise (default) vs Total Expired Members
  const [expiredMode, setExpiredMode] = useState<'monthly' | 'all'>('monthly');
  const [selectedMonth, setSelectedMonth] = useState<string>(todayStr.slice(0, 7));
  const [expiredSearch, setExpiredSearch] = useState('');

  const summary = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let expiredInMonth = 0;
    let expiredTotal = 0;
    members.forEach((m) => {
      const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
      if (eff === 'Active') active++;
      else if (eff === 'Inactive') inactive++;
      else {
        expiredTotal++;
        if (m.renewalDate.startsWith(selectedMonth)) {
          expiredInMonth++;
        }
      }
    });
    return { totalActive: active, inactive, expired: expiredInMonth, expiredTotal };
  }, [members, todayStr, selectedMonth]);

  // Tab 1: Active Members (Active only — New/Rejoin at top, then 1st to 30th/31st date-wise)
  const filteredTotalMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members
      .filter((m) => {
        const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
        if (eff !== 'Active') return false;
        if (q) {
          const hit =
            m.fullName.toLowerCase().includes(q) ||
            m.memberId.toLowerCase().includes(q) ||
            m.phone.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const aNew = isNewMemberActive(a.startDate, a.fullName, todayStr) ? 0 : 1;
        const bNew = isNewMemberActive(b.startDate, b.fullName, todayStr) ? 0 : 1;
        if (aNew !== bNew) return aNew - bNew;
        // Then 1st to 30th/31st date-wise ascending by day of month
        const aDay = Number(a.startDate?.slice(8, 10)) || 99;
        const bDay = Number(b.startDate?.slice(8, 10)) || 99;
        if (aDay !== bDay) return aDay - bDay;
        const byDate = a.startDate.localeCompare(b.startDate);
        if (byDate !== 0) return byDate;
        return a.memberId.localeCompare(b.memberId);
      });
  }, [members, search, todayStr]);

  // Tab: Total Members (Active, Inactive, and ONLY latest/current month Expired — New/Rejoin at top, then 1st to 30th/31st)
  const totalCurrentMonthCount = useMemo(() => {
    const currentMonthKey = todayStr.slice(0, 7);
    return members.filter((m) => {
      const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
      return eff !== 'Expired' || m.renewalDate.startsWith(currentMonthKey);
    }).length;
  }, [members, todayStr]);

  const filteredAllMembers = useMemo(() => {
    const q = allMembersSearch.trim().toLowerCase();
    const currentMonthKey = todayStr.slice(0, 7);
    return members
      .filter((m) => {
        const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
        if (eff === 'Expired' && !m.renewalDate.startsWith(currentMonthKey)) return false;
        if (!q) return true;
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aNew = isNewMemberActive(a.startDate, a.fullName, todayStr) ? 0 : 1;
        const bNew = isNewMemberActive(b.startDate, b.fullName, todayStr) ? 0 : 1;
        if (aNew !== bNew) return aNew - bNew;
        const aDay = Number(a.startDate?.slice(8, 10)) || 99;
        const bDay = Number(b.startDate?.slice(8, 10)) || 99;
        if (aDay !== bDay) return aDay - bDay;
        const byDate = a.startDate.localeCompare(b.startDate);
        if (byDate !== 0) return byDate;
        return a.memberId.localeCompare(b.memberId);
      });
  }, [members, allMembersSearch, todayStr]);

  // Tab 2: Inactive Members (auto-inactive after 12:00 AM midnight when renewalDate < todayStr without payment)
  const filteredInactiveMembers = useMemo(() => {
    const q = inactiveSearch.trim().toLowerCase();
    return members
      .filter((m) => {
        const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
        if (eff !== 'Inactive') return false;
        if (q) {
          const hit =
            m.fullName.toLowerCase().includes(q) ||
            m.memberId.toLowerCase().includes(q) ||
            m.phone.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
  }, [members, inactiveSearch, todayStr]);

  // Tab 3: Expired Members (Month Wise or Total Expired Members)
  const filteredExpiredMembers = useMemo(() => {
    const q = expiredSearch.trim().toLowerCase();
    return members
      .filter((m) => {
        const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
        if (eff !== 'Expired') return false;
        if (expiredMode === 'monthly' && !m.renewalDate.startsWith(selectedMonth)) return false;

        if (q) {
          const hit =
            m.fullName.toLowerCase().includes(q) ||
            m.memberId.toLowerCase().includes(q) ||
            m.phone.toLowerCase().includes(q);
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.renewalDate.localeCompare(a.renewalDate));
  }, [members, expiredMode, selectedMonth, expiredSearch, todayStr]);

  // Tab 4: New / Rejoin Members (auto-removed on the 1st of next month)
  const [newMemberSearch, setNewMemberSearch] = useState('');
  const newMembersList = useMemo(() => {
    const q = newMemberSearch.trim().toLowerCase();
    return members.filter((m) => {
      if (!isNewMemberActive(m.startDate, m.fullName, todayStr)) return false;
      if (q) {
        return (
          m.fullName.toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [members, newMemberSearch, todayStr]);

  const totalNewCount = useMemo(
    () => members.filter((m) => isNewMemberActive(m.startDate, m.fullName, todayStr)).length,
    [members, todayStr]
  );

  const expiredFeeSum = useMemo(
    () => filteredExpiredMembers.reduce((acc, m) => acc + (m.monthlyFee || 0), 0),
    [filteredExpiredMembers]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Members Directory
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Active members, auto-inactive members (past midnight without payment), and expired members.
          </p>
        </div>

        {/* Summary KPIs (Clickable) */}
        <div className="grid grid-cols-3 gap-2.5">
          <button
            type="button"
            onClick={() => onTabChange('active-members')}
            className={`gym-card rounded-xl px-4 py-2.5 text-left cursor-pointer transition-all hover:border-blue-400/50 ${
              activeTab === 'active-members' ? 'ring-1 ring-blue-400/60 border-blue-400/50' : ''
            }`}
          >
            <p className="text-[11px] text-zinc-400">Active</p>
            <p className="text-lg font-bold font-mono tabular-nums text-white">{summary.totalActive}</p>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('inactive-members')}
            className={`gym-card rounded-xl px-4 py-2.5 text-left cursor-pointer transition-all hover:border-blue-400/50 ${
              activeTab === 'inactive-members' ? 'ring-1 ring-blue-400/60 border-blue-400/50' : ''
            }`}
          >
            <p className="text-[11px] text-zinc-400">Inactive</p>
            <p className="text-lg font-bold font-mono tabular-nums text-zinc-200">{summary.inactive}</p>
          </button>
          <button
            type="button"
            onClick={() => onTabChange('expired-members')}
            className={`gym-card rounded-xl px-4 py-2.5 text-left cursor-pointer transition-all hover:border-blue-400/50 ${
              activeTab === 'expired-members' ? 'ring-1 ring-blue-400/60 border-blue-400/50' : ''
            }`}
          >
            <p className="text-[11px] text-zinc-400">Expired</p>
            <p className="text-lg font-bold font-mono tabular-nums text-zinc-200">{summary.expired}</p>
          </button>
        </div>
      </div>

      {/* Mobile order: Row 1 = Total | Row 2 = Active & Inactive | Row 3 = New & Expired */}
      <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 border-b border-blue-400/15 pb-3">
        <button
          type="button"
          onClick={() => onTabChange('total-all-members')}
          className={`col-span-2 sm:col-span-1 inline-flex items-center justify-center sm:justify-start gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'total-all-members'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>Total Members</span>
          <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/15">
            {totalCurrentMonthCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('active-members')}
          className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'active-members'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>Active Members</span>
          <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/15">
            {summary.totalActive}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('inactive-members')}
          className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'inactive-members'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <PauseCircle className="w-4 h-4 shrink-0" />
          <span>Inactive Members</span>
          <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/15">
            {summary.inactive}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('new-members')}
          className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'new-members'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>New Member</span>
          <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/15">
            {totalNewCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('expired-members')}
          className={`inline-flex items-center justify-center sm:justify-start gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'expired-members'
              ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Expired Members</span>
          <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/15">
            {summary.expired}
          </span>
        </button>
      </div>

      {/* TAB 1: Active Members (View & Expired button) */}
      {activeTab === 'active-members' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search active members by name, ID, or phone..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-500/70 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {loading ? (
            <div className="gym-card rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
              <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
              <span>Loading member details...</span>
            </div>
          ) : filteredTotalMembers.length === 0 ? (
            <div className="gym-card rounded-xl p-12 text-center space-y-2">
              <Users className="w-10 h-10 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-white">No active members found</p>
              <p className="text-xs text-zinc-400">
                Add members from Add / Edit Members or check Inactive / Expired Members.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTotalMembers.map((member) => {
                const eff = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
                const daysLeft = getDaysUntil(member.renewalDate, todayStr);
                const expSoon = isExpiringSoon(member.renewalDate, eff, expiringSoonDays, todayStr);
                const isNewSignup = isNewMemberActive(member.startDate, member.fullName, todayStr);
                const displayName = getMemberDisplayName(member.fullName, member.startDate, todayStr);
                const avatarSrc =
                  member.profilePicture || (member.hasIdCard ? member.idCardThumb : '');

                const completion = getRequiredProfileCompletion(member);
                return (
                  <div
                    key={member.memberId}
                    className={`rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                      isNewSignup
                        ? 'border-2 border-amber-400/80 bg-gradient-to-br from-amber-500/20 via-amber-400/10 to-orange-500/10 shadow-lg shadow-amber-500/15'
                        : 'gym-card hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {avatarSrc ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (member.profilePicture) {
                                  setPhotoPreview({ src: member.profilePicture, name: displayName });
                                } else if (member.hasIdCard) {
                                  setPhotoPreview({ src: avatarSrc, name: displayName });
                                  try {
                                    const fullCard = await getMemberCard(member.memberId);
                                    if (fullCard?.imageDataUrl) {
                                      setPhotoPreview({ src: fullCard.imageDataUrl, name: displayName });
                                    }
                                  } catch {
                                    // keep thumbnail fallback
                                  }
                                }
                              }}
                              className="shrink-0 cursor-pointer rounded-xl overflow-hidden border border-white/15 hover:border-sky-400/60 transition-colors"
                              title="Click to view photo"
                            >
                              <img
                                src={avatarSrc}
                                alt={displayName}
                                className="w-12 h-12 object-cover"
                              />
                            </button>
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-white/5 border border-blue-400/15 flex items-center justify-center text-zinc-500 shrink-0">
                              <CreditCard className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-zinc-400">
                                {member.memberId}
                              </span>
                              {isNewSignup && (
                                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-amber-400 text-zinc-950 shadow-sm">
                                  {/^\s*rejoin\b/i.test(member.fullName) ? 'Rejoin' : 'New'}
                                </span>
                              )}
                            </div>
                            <h3 className={`text-base font-bold truncate ${isNewSignup ? 'text-amber-200' : 'text-white'}`}>
                              {displayName}
                            </h3>
                            {member.doorAccess === 'Not Yet' && (
                              <p className="text-[11px] font-bold text-red-400 mt-0.5">
                                Please Setup Face ID
                              </p>
                            )}
                          </div>
                        </div>

                        <StatusLabel status={eff} expiringSoon={expSoon} daysLeft={daysLeft} />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/8 text-xs">
                        <div className="flex items-center gap-2 text-zinc-300">
                          <Phone className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                          <span className="font-mono truncate">{member.phone}</span>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 font-mono font-semibold text-emerald-400">
                          <span>{formatPKR(member.monthlyFee)}/mo</span>
                        </div>
                        <div className="text-zinc-400">
                          Start:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.startDate)}
                          </span>
                        </div>
                        <div className="text-right text-zinc-400">
                          Renewal:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.renewalDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/8">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                            completion === 100
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                          }`}
                        >
                          Profile {completion}% Complete
                        </span>
                        {completion < 100 && (
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-rose-500/15 text-rose-300 border-rose-400/30">
                            Incomplete Profile
                          </span>
                        )}
                        {(pendingByMember.get(member.memberId) || 0) > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-amber-500/20 text-amber-200 border-amber-400/40 font-mono">
                            Pending: {pendingByMember.get(member.memberId)} RM
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => onViewProfile(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-sm shadow-blue-600/20 rounded-lg transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkExpired(member)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 rounded-lg transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Expired</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: Total Members (All: Active, Inactive, Expired) */}
      {activeTab === 'total-all-members' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={allMembersSearch}
              onChange={(e) => setAllMembersSearch(e.target.value)}
              placeholder="Search all members (Active, Inactive, Expired)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-500/70 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {loading ? (
            <div className="gym-card rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
              <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
              <span>Loading all members...</span>
            </div>
          ) : filteredAllMembers.length === 0 ? (
            <div className="gym-card rounded-xl p-12 text-center space-y-2">
              <Users className="w-10 h-10 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-white">No members found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAllMembers.map((member) => {
                const eff = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
                const daysLeft = getDaysUntil(member.renewalDate, todayStr);
                const expSoon = isExpiringSoon(member.renewalDate, eff, expiringSoonDays, todayStr);
                const isNewSignup = isNewMemberActive(member.startDate, member.fullName, todayStr);
                const displayName = getMemberDisplayName(member.fullName, member.startDate, todayStr);
                const avatarSrc =
                  member.profilePicture || (member.hasIdCard ? member.idCardThumb : '');
                const completion = getRequiredProfileCompletion(member);
                const pendingAmt = pendingByMember.get(member.memberId) || 0;

                return (
                  <div
                    key={member.memberId}
                    className={`rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                      isNewSignup
                        ? 'border-2 border-amber-400/80 bg-gradient-to-br from-amber-500/20 via-amber-400/10 to-orange-500/10 shadow-lg shadow-amber-500/15'
                        : 'gym-card hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={displayName}
                              className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-white/5 border border-blue-400/15 flex items-center justify-center text-zinc-500 shrink-0">
                              <CreditCard className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-zinc-400">
                                {member.memberId}
                              </span>
                              {isNewSignup && (
                                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-amber-400 text-zinc-950 shadow-sm">
                                  {/^\s*rejoin\b/i.test(member.fullName) ? 'Rejoin' : 'New'}
                                </span>
                              )}
                            </div>
                            <h3 className={`text-base font-bold truncate ${isNewSignup ? 'text-amber-200' : 'text-white'}`}>
                              {displayName}
                            </h3>
                            {member.doorAccess === 'Not Yet' && (
                              <p className="text-[11px] font-bold text-red-400 mt-0.5">
                                Please Setup Face ID
                              </p>
                            )}
                          </div>
                        </div>

                        <StatusLabel status={eff} expiringSoon={expSoon} daysLeft={daysLeft} />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/8 text-xs">
                        <div className="flex items-center gap-2 text-zinc-300">
                          <Phone className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                          <span className="font-mono truncate">{member.phone}</span>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 font-mono font-semibold text-emerald-400">
                          <span>{formatPKR(member.monthlyFee)}/mo</span>
                        </div>
                        <div className="text-zinc-400">
                          Start:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.startDate)}
                          </span>
                        </div>
                        <div className="text-right text-zinc-400">
                          Renewal:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.renewalDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/8">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                            completion === 100
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                          }`}
                        >
                          Profile {completion}% Complete
                        </span>
                        {completion < 100 && (
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-rose-500/15 text-rose-300 border-rose-400/30">
                            Incomplete Profile
                          </span>
                        )}
                        {pendingAmt > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-amber-500/20 text-amber-200 border-amber-400/40 font-mono">
                            Pending: {pendingAmt} RM
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => onViewProfile(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-sm shadow-blue-600/20 rounded-lg transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Inactive Members (Auto-inactive after midnight if unpaid) */}
      {activeTab === 'inactive-members' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={inactiveSearch}
              onChange={(e) => setInactiveSearch(e.target.value)}
              placeholder="Search inactive members by name, ID, or phone..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-500/70 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          <div className="gym-card rounded-xl overflow-hidden">
            {filteredInactiveMembers.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <PauseCircle className="w-10 h-10 text-zinc-500 mx-auto" />
                <p className="text-sm font-medium text-white">No inactive members</p>
                <p className="text-xs text-zinc-400">
                  Members whose renewal date passes 12:00 AM without payment automatically appear here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {filteredInactiveMembers.map((member) => {
                  const daysOverdue = Math.max(0, Math.abs(getDaysUntil(member.renewalDate, todayStr)));
                  return (
                    <div
                      key={member.memberId}
                      className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded">
                            {member.memberId}
                          </span>
                          <span className="text-sm font-bold text-white">
                            {member.fullName}
                          </span>
                          <StatusLabel status="Inactive" />
                          {daysOverdue > 0 && (
                            <span className="text-xs font-mono text-zinc-400">
                              ({daysOverdue}d past renewal)
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                          <span className="font-mono">{member.phone}</span>
                          <span>
                            Fee:{' '}
                            <span className="text-emerald-400 font-mono">
                              {formatPKR(member.monthlyFee)}
                            </span>
                          </span>
                          <span>
                            Renewal Due:{' '}
                            <span className="text-zinc-300 font-mono">
                              {formatDisplayDate(member.renewalDate)}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {(() => {
                          const onCooldown = isWhatsAppOnCooldown(member.memberId);
                          return (
                            <button
                              type="button"
                              disabled={onCooldown}
                              onClick={() => setWaTarget(member)}
                              title={onCooldown ? 'Already sent within last 24 hours' : 'Send WhatsApp reminder'}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{onCooldown ? 'Sent (24h)' : 'WhatsApp'}</span>
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => onGoToPayments(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white rounded-lg transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Pay &amp; Activate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewProfile(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-[#111B33] hover:bg-[#192748] border border-blue-400/15 rounded-lg transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkExpired(member)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 rounded-lg transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Expired</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Expired Members (Month Wise & Total Expired Members) */}
      {activeTab === 'expired-members' && (
        <div className="space-y-4">
          <div className="gym-card rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex rounded-xl bg-[#060B18] p-1 border border-blue-400/15 gap-1">
                <button
                  type="button"
                  onClick={() => setExpiredMode('monthly')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    expiredMode === 'monthly'
                      ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-sm shadow-blue-600/25'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <CalendarDays className="w-3.5 h-3.5" />
                  <span>Month Wise</span>
                </button>
                <button
                  type="button"
                  onClick={() => setExpiredMode('all')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    expiredMode === 'all'
                      ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-sm shadow-blue-600/25'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Total Expired Members ({summary.expiredTotal})</span>
                </button>
              </div>

              {expiredMode === 'monthly' && (
                <div className="flex items-center gap-2">
                  <label htmlFor="expired-month" className="text-xs text-zinc-300 font-medium">
                    Expiry Month:
                  </label>
                  <input
                    id="expired-month"
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(e.target.value)}
                    className="px-3.5 py-1.5 text-xs font-mono font-semibold bg-gradient-to-r from-blue-600/30 to-sky-500/20 border border-blue-400/70 hover:border-sky-300 rounded-lg text-sky-100 cursor-pointer focus:outline-none focus:border-sky-300"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={expiredSearch}
                  onChange={(e) => setExpiredSearch(e.target.value)}
                  placeholder="Search expired..."
                  className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs bg-[#060B18] border border-blue-500/70 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
                />
              </div>
              <div className="text-xs font-mono text-zinc-200 bg-white/5 border border-white/15 px-3 py-1.5 rounded-lg">
                {filteredExpiredMembers.length} expired · {formatPKR(expiredFeeSum)}
              </div>
            </div>
          </div>

          <div className="gym-card rounded-xl overflow-hidden">
            {filteredExpiredMembers.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <AlertTriangle className="w-10 h-10 text-zinc-500 mx-auto" />
                <p className="text-sm font-medium text-white">
                  No expired members for this month
                </p>
                <p className="text-xs text-zinc-400">
                  Select another month from the Expiry Month calendar picker.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {filteredExpiredMembers.map((member) => {
                  const daysOverdue = Math.max(0, Math.abs(getDaysUntil(member.renewalDate, todayStr)));
                  return (
                    <div
                      key={member.memberId}
                      className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded">
                            {member.memberId}
                          </span>
                          <span className="text-sm font-bold text-white">
                            {member.fullName}
                          </span>
                          <StatusLabel status="Expired" daysLeft={-daysOverdue} />
                        </div>
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                          <span className="font-mono">{member.phone}</span>
                          <span>
                            Fee:{' '}
                            <span className="text-emerald-400 font-mono">
                              {formatPKR(member.monthlyFee)}
                            </span>
                          </span>
                          <span>
                            Renewal:{' '}
                            <span className="text-zinc-300 font-mono">
                              {formatDisplayDate(member.renewalDate)}
                            </span>
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {role === 'admin' && (() => {
                          const onCooldown = isWhatsAppOnCooldown(member.memberId);
                          return (
                            <button
                              type="button"
                              disabled={onCooldown}
                              onClick={() => setWaTarget(member)}
                              title={onCooldown ? 'Already sent within last 24 hours' : 'Send WhatsApp reminder'}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{onCooldown ? 'Sent (24h)' : 'WhatsApp'}</span>
                            </button>
                          );
                        })()}
                        <button
                          type="button"
                          onClick={() => onGoToPayments(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white rounded-lg transition-colors cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Pay &amp; Renew</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onViewProfile(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-200 bg-[#111B33] hover:bg-[#192748] border border-blue-400/15 rounded-lg transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: New Member (Same Amber Card UI + View Receipt) */}
      {activeTab === 'new-members' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={newMemberSearch}
              onChange={(e) => setNewMemberSearch(e.target.value)}
              placeholder="Search New / Rejoin members..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-500/70 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {newMembersList.length === 0 ? (
            <div className="gym-card rounded-xl p-12 text-center space-y-2">
              <Sparkles className="w-10 h-10 text-zinc-500 mx-auto" />
              <p className="text-sm font-medium text-white">No active New / Rejoin members</p>
              <p className="text-xs text-zinc-400">
                Members whose name starts with New or Rejoin appear here during their joining month only.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {newMembersList.map((member) => {
                const eff = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
                const daysLeft = getDaysUntil(member.renewalDate, todayStr);
                const expSoon = isExpiringSoon(member.renewalDate, eff, expiringSoonDays, todayStr);
                const isRejoin = /^\s*rejoin\b/i.test(member.fullName);
                const avatarSrc = member.profilePicture || (member.hasIdCard ? member.idCardThumb : '');
                const completion = getRequiredProfileCompletion(member);

                return (
                  <div
                    key={member.memberId}
                    className="rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all border-2 border-amber-400/80 bg-gradient-to-br from-amber-500/20 via-amber-400/10 to-orange-500/10 shadow-lg shadow-amber-500/15"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {avatarSrc ? (
                            <button
                              type="button"
                              onClick={async () => {
                                if (member.profilePicture) {
                                  setPhotoPreview({ src: member.profilePicture, name: member.fullName });
                                } else if (member.hasIdCard) {
                                  setPhotoPreview({ src: avatarSrc, name: member.fullName });
                                  try {
                                    const fullCard = await getMemberCard(member.memberId);
                                    if (fullCard?.imageDataUrl) {
                                      setPhotoPreview({ src: fullCard.imageDataUrl, name: member.fullName });
                                    }
                                  } catch {
                                    // keep thumbnail fallback
                                  }
                                }
                              }}
                              className="shrink-0 cursor-pointer rounded-xl overflow-hidden border border-white/15 hover:border-sky-400/60 transition-colors"
                              title="Click to view photo"
                            >
                              <img
                                src={avatarSrc}
                                alt={member.fullName}
                                className="w-12 h-12 object-cover"
                              />
                            </button>
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-white/5 border border-blue-400/15 flex items-center justify-center text-zinc-500 shrink-0">
                              <CreditCard className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-zinc-400">
                                {member.memberId}
                              </span>
                              <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-amber-400 text-zinc-950 shadow-sm">
                                {isRejoin ? 'Rejoin' : 'New'}
                              </span>
                            </div>
                            <h3 className="text-base font-bold truncate text-amber-200">
                              {member.fullName}
                            </h3>
                            {member.doorAccess === 'Not Yet' && (
                              <p className="text-[11px] font-bold text-red-400 mt-0.5">
                                Please Setup Face ID
                              </p>
                            )}
                          </div>
                        </div>

                        <StatusLabel status={eff} expiringSoon={expSoon} daysLeft={daysLeft} />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/8 text-xs">
                        <div className="flex items-center gap-2 text-zinc-300">
                          <Phone className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                          <span className="font-mono truncate">{member.phone}</span>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 font-mono font-semibold text-emerald-400">
                          <span>{formatPKR(member.monthlyFee)}/mo</span>
                        </div>
                        <div className="text-zinc-400">
                          Start:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.startDate)}
                          </span>
                        </div>
                        <div className="text-right text-zinc-400">
                          Renewal:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.renewalDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/8">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                          completion === 100
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                            : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                        }`}
                      >
                        Profile {completion}% Complete
                      </span>
                      <div className="flex flex-wrap items-center gap-2 ml-auto">
                        {member.receiptDataUrl && (
                          <button
                            type="button"
                            onClick={() => setReceiptPreview(member.receiptDataUrl!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/30 rounded-lg cursor-pointer"
                          >
                            <span>View Receipt</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onViewProfile(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-sm shadow-blue-600/20 rounded-lg transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onMarkExpired(member)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 rounded-lg transition-colors cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Expired</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: Total Members (All: Active, Inactive, Expired) */}
      {activeTab === 'total-all-members' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={allMembersSearch}
              onChange={(e) => setAllMembersSearch(e.target.value)}
              placeholder="Search all members (Active, Inactive, Expired)..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-500/70 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {loading ? (
            <div className="gym-card rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
              <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
              <span>Loading all members...</span>
            </div>
          ) : filteredAllMembers.length === 0 ? (
            <div className="gym-card rounded-xl p-12 text-center space-y-2">
              <Users className="w-10 h-10 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-white">No members found</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredAllMembers.map((member) => {
                const eff = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
                const daysLeft = getDaysUntil(member.renewalDate, todayStr);
                const expSoon = isExpiringSoon(member.renewalDate, eff, expiringSoonDays, todayStr);
                const isNewSignup = isNewMemberActive(member.startDate, member.fullName, todayStr);
                const displayName = getMemberDisplayName(member.fullName, member.startDate, todayStr);
                const avatarSrc =
                  member.profilePicture || (member.hasIdCard ? member.idCardThumb : '');
                const completion = getRequiredProfileCompletion(member);
                const pendingAmt = pendingByMember.get(member.memberId) || 0;

                return (
                  <div
                    key={member.memberId}
                    className={`rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                      isNewSignup
                        ? 'border-2 border-amber-400/80 bg-gradient-to-br from-amber-500/20 via-amber-400/10 to-orange-500/10 shadow-lg shadow-amber-500/15'
                        : 'gym-card hover:border-white/20'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {avatarSrc ? (
                            <img
                              src={avatarSrc}
                              alt={displayName}
                              className="w-12 h-12 rounded-xl object-cover border border-white/15 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-white/5 border border-blue-400/15 flex items-center justify-center text-zinc-500 shrink-0">
                              <CreditCard className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono text-zinc-400">
                                {member.memberId}
                              </span>
                              {isNewSignup && (
                                <span className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded bg-amber-400 text-zinc-950 shadow-sm">
                                  {/^\s*rejoin\b/i.test(member.fullName) ? 'Rejoin' : 'New'}
                                </span>
                              )}
                            </div>
                            <h3 className={`text-base font-bold truncate ${isNewSignup ? 'text-amber-200' : 'text-white'}`}>
                              {displayName}
                            </h3>
                            {member.doorAccess === 'Not Yet' && (
                              <p className="text-[11px] font-bold text-red-400 mt-0.5">
                                Please Setup Face ID
                              </p>
                            )}
                          </div>
                        </div>

                        <StatusLabel status={eff} expiringSoon={expSoon} daysLeft={daysLeft} />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/8 text-xs">
                        <div className="flex items-center gap-2 text-zinc-300">
                          <Phone className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                          <span className="font-mono truncate">{member.phone}</span>
                        </div>
                        <div className="flex items-center justify-end gap-1.5 font-mono font-semibold text-emerald-400">
                          <span>{formatPKR(member.monthlyFee)}/mo</span>
                        </div>
                        <div className="text-zinc-400">
                          Start:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.startDate)}
                          </span>
                        </div>
                        <div className="text-right text-zinc-400">
                          Renewal:{' '}
                          <span className="text-zinc-200 font-mono">
                            {formatDisplayDate(member.renewalDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/8">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                            completion === 100
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                              : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                          }`}
                        >
                          Profile {completion}% Complete
                        </span>
                        {completion < 100 && (
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-rose-500/15 text-rose-300 border-rose-400/30">
                            Incomplete Profile
                          </span>
                        )}
                        {pendingAmt > 0 && (
                          <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-amber-500/20 text-amber-200 border-amber-400/40 font-mono">
                            Pending: {pendingAmt} RM
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => onViewProfile(member.memberId)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-sm shadow-blue-600/20 rounded-lg transition-all cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>View</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <WhatsAppReminderModal
        member={waTarget}
        context="past-due"
        onClose={() => setWaTarget(null)}
        onSent={() => setWaTick((t) => t + 1)}
      />

      {receiptPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setReceiptPreview(null)}
        >
          <button
            type="button"
            onClick={() => setReceiptPreview(null)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white cursor-pointer"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={receiptPreview}
            alt="Member Receipt"
            className="max-w-full max-h-[85vh] rounded-xl border border-blue-400/30"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {photoPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
          onClick={() => setPhotoPreview(null)}
        >
          <button
            type="button"
            onClick={() => setPhotoPreview(null)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white cursor-pointer"
            aria-label="Close photo preview"
          >
            <X className="w-5 h-5" />
          </button>
          <div className="text-center space-y-3" onClick={(e) => e.stopPropagation()}>
            <img
              src={photoPreview.src}
              alt={photoPreview.name}
              className="w-[min(92vw,520px)] max-h-[82vh] object-contain rounded-2xl border border-blue-400/30 shadow-2xl mx-auto bg-[#060B18]"
            />
            <p className="text-sm font-semibold text-white">{photoPreview.name}</p>
          </div>
        </div>
      )}
    </div>
  );
}
