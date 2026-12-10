import { useMemo, useState } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  CalendarCheck,
  CalendarX,
  Clock,
  Wallet,
  UserPlus,
  ArrowRight,
  Check,
  X,
} from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  formatPKR,
  getDaysUntil,
  getTodayStr,
  isExpiringSoon,
} from '../lib/dateUtils';
import { markMemberAttendance } from '../services/gymService';
import { AttendanceRecord, AttendanceStatus, Member, NavSection } from '../types/gym';
import { StatusLabel } from '../components/StatusLabel';

interface DashboardPageProps {
  members: Member[];
  todayAttendance: AttendanceRecord[];
  expiringSoonDays: number;
  adminUid: string;
  loading: boolean;
  onNavigate: (section: NavSection) => void;
  onOpenProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function DashboardPage({
  members,
  todayAttendance,
  expiringSoonDays,
  adminUid,
  loading,
  onNavigate,
  onOpenProfile,
  onNotify,
}: DashboardPageProps) {
  const [optimisticStatus, setOptimisticStatus] = useState<Record<string, AttendanceStatus>>({});
  const todayStr = getTodayStr();

  const todayMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    todayAttendance.forEach((rec) => map.set(rec.memberId, rec.status));
    Object.entries(optimisticStatus).forEach(([id, st]) => map.set(id, st));
    return map;
  }, [todayAttendance, optimisticStatus]);

  const stats = useMemo(() => {
    let activeCount = 0;
    let expiredCount = 0;
    let expiringSoonCount = 0;
    let activeMonthlyFees = 0;

    members.forEach((m) => {
      const effective = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
      if (effective === 'Active') {
        activeCount++;
        activeMonthlyFees += m.monthlyFee || 0;
        if (isExpiringSoon(m.renewalDate, effective, expiringSoonDays, todayStr)) {
          expiringSoonCount++;
        }
      } else if (effective === 'Expired') {
        expiredCount++;
      }
    });

    let todayPresent = 0;
    let todayAbsent = 0;
    todayMap.forEach((status) => {
      if (status === 'Present') todayPresent++;
      else if (status === 'Absent') todayAbsent++;
    });

    return {
      totalMembers: members.length,
      activeMembers: activeCount,
      expiredMembers: expiredCount,
      todayPresent,
      todayAbsent,
      expiringSoon: expiringSoonCount,
      totalMonthlyFees: activeMonthlyFees,
    };
  }, [members, todayMap, expiringSoonDays, todayStr]);

  const urgentRenewals = useMemo(() => {
    return members
      .filter((m) => {
        const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
        if (eff === 'Inactive') return false;
        const days = getDaysUntil(m.renewalDate, todayStr);
        return days <= expiringSoonDays;
      })
      .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate))
      .slice(0, 6);
  }, [members, expiringSoonDays, todayStr]);

  const quickAttendanceList = useMemo(() => {
    return members
      .filter((m) => computeEffectiveStatus(m.renewalDate, m.status, todayStr) !== 'Inactive')
      .slice(0, 6);
  }, [members, todayStr]);

  const handleQuickMark = async (member: Member, status: AttendanceStatus) => {
    const existed = todayAttendance.some((r) => r.memberId === member.memberId);
    setOptimisticStatus((prev) => ({ ...prev, [member.memberId]: status }));
    try {
      await markMemberAttendance(member.memberId, todayStr, status, '', adminUid, existed);
      onNotify('success', `Marked ${status}`, `${member.fullName} marked ${status.toLowerCase()} for today.`);
    } catch (err) {
      setOptimisticStatus((prev) => {
        const next = { ...prev };
        delete next[member.memberId];
        return next;
      });
      onNotify('error', 'Failed to mark attendance', err instanceof Error ? err.message : String(err));
    }
  };

  const kpiCards = [
    {
      label: 'Total Members',
      value: String(stats.totalMembers),
      sub: 'Registered profiles',
      icon: Users,
      color: 'text-white',
      topGlow: 'via-white/25',
      onClick: () => onNavigate('members'),
    },
    {
      label: 'Active Members',
      value: String(stats.activeMembers),
      sub: 'Valid memberships',
      icon: UserCheck,
      color: 'text-emerald-400',
      topGlow: 'via-emerald-500/60',
      onClick: () => onNavigate('members'),
    },
    {
      label: 'Expired Memberships',
      value: String(stats.expiredMembers),
      sub: 'Renewal overdue',
      icon: UserX,
      color: 'text-red-400',
      topGlow: 'via-red-500/60',
      onClick: () => onNavigate('renewals'),
    },
    {
      label: "Today's Present Members",
      value: String(stats.todayPresent),
      sub: formatDisplayDate(todayStr),
      icon: CalendarCheck,
      color: 'text-emerald-400',
      topGlow: 'via-emerald-500/60',
      onClick: () => onNavigate('attendance'),
    },
    {
      label: "Today's Absent Members",
      value: String(stats.todayAbsent),
      sub: formatDisplayDate(todayStr),
      icon: CalendarX,
      color: 'text-red-400',
      topGlow: 'via-red-500/60',
      onClick: () => onNavigate('attendance'),
    },
    {
      label: 'Memberships Expiring Soon',
      value: String(stats.expiringSoon),
      sub: `Within next ${expiringSoonDays} days`,
      icon: Clock,
      color: 'text-amber-400',
      topGlow: 'via-amber-500/60',
      onClick: () => onNavigate('renewals'),
    },
    {
      label: 'Total Monthly Membership Fees',
      value: formatPKR(stats.totalMonthlyFees),
      sub: 'Active monthly recurring revenue',
      icon: Wallet,
      color: 'text-orange-400',
      topGlow: 'via-orange-500/70',
      onClick: () => onNavigate('renewals'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Gym Overview
          </h2>
          <p className="text-sm text-gray-400 mt-0.5">
            Live metrics for memberships, today&apos;s check-ins, renewals, and monthly PKR fees.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('add-member')}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-sm font-semibold rounded-lg transition-all shadow-lg shadow-orange-500/15 cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add New Member</span>
        </button>
      </div>

      {/* 7 KPI Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpiCards.map((card, idx) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className={`relative overflow-hidden text-left bg-[#12141A] hover:bg-[#171A22] border border-white/10 hover:border-white/20 rounded-xl p-5 flex flex-col justify-between gap-3 transition-all cursor-pointer ${
                idx === 6 ? 'sm:col-span-2 lg:col-span-2' : ''
              }`}
            >
              <div
                aria-hidden="true"
                className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${card.topGlow} to-transparent`}
              />
              <div className="flex items-center justify-between gap-3 w-full">
                <span className="text-xs font-medium text-gray-400">{card.label}</span>
                <Icon className={`w-4 h-4 shrink-0 ${card.color}`} />
              </div>
              <div className="space-y-1">
                {loading ? (
                  <div className="h-8 w-24 bg-white/10 rounded animate-pulse" />
                ) : (
                  <p className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums ${card.color}`}>
                    {card.value}
                  </p>
                )}
                <p className="text-xs text-gray-500">{card.sub}</p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Two-Column Action Panels */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {/* Today's Quick Attendance */}
        <section className="bg-[#12141A] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white font-display">
                Today&apos;s Quick Attendance
              </h3>
              <p className="text-xs text-gray-400">{formatDisplayDate(todayStr)}</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="inline-flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 cursor-pointer whitespace-nowrap"
            >
              <span>Full Roll Call</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {quickAttendanceList.length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-400">
              No active members available yet. Add a member to start marking attendance.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {quickAttendanceList.map((member) => {
                const status = todayMap.get(member.memberId);
                const initials = member.fullName
                  .split(' ')
                  .slice(0, 2)
                  .map((p) => p[0]?.toUpperCase() || '')
                  .join('');

                return (
                  <div
                    key={member.memberId}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(member.memberId)}
                      className="flex items-center gap-3 text-left min-w-0 group cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-lg bg-[#1B1E26] border border-white/10 flex items-center justify-center text-xs font-bold text-orange-400 shrink-0">
                        {initials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-100 group-hover:text-orange-400 truncate transition-colors">
                          {member.fullName}
                        </p>
                        <p className="text-xs text-gray-500 font-mono">
                          {member.memberId} · {member.phone}
                        </p>
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0 sm:ml-auto">
                      <button
                        type="button"
                        onClick={() => handleQuickMark(member, 'Present')}
                        className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          status === 'Present'
                            ? 'bg-emerald-600 text-white'
                            : 'bg-[#1B1E26] text-gray-300 hover:bg-emerald-600/20 hover:text-emerald-300 border border-white/10'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Present</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleQuickMark(member, 'Absent')}
                        className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1 px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                          status === 'Absent'
                            ? 'bg-red-600 text-white'
                            : 'bg-[#1B1E26] text-gray-300 hover:bg-red-600/20 hover:text-red-300 border border-white/10'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Absent</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Expiring & Expired Memberships */}
        <section className="bg-[#12141A] border border-white/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white font-display">
                Renewals Attention List
              </h3>
              <p className="text-xs text-gray-400">
                Expired or expiring within {expiringSoonDays} days
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('renewals')}
              className="inline-flex items-center gap-1 text-xs font-medium text-orange-400 hover:text-orange-300 cursor-pointer whitespace-nowrap"
            >
              <span>Manage Renewals</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentRenewals.length === 0 ? (
            <div className="py-10 text-center text-sm text-gray-400">
              All active memberships are up to date with no renewals due soon.
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {urgentRenewals.map((member) => {
                const effective = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
                const daysLeft = getDaysUntil(member.renewalDate, todayStr);
                const expSoon = isExpiringSoon(member.renewalDate, effective, expiringSoonDays, todayStr);

                return (
                  <div
                    key={member.memberId}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile(member.memberId)}
                      className="text-left min-w-0 group cursor-pointer"
                    >
                      <p className="text-sm font-medium text-gray-100 group-hover:text-orange-400 truncate transition-colors">
                        {member.fullName}
                      </p>
                      <p className="text-xs text-gray-500 font-mono tabular-nums">
                        {member.memberId} · Due {formatDisplayDate(member.renewalDate)}
                      </p>
                    </button>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="hidden sm:inline text-xs font-mono tabular-nums text-gray-300">
                        {formatPKR(member.monthlyFee)}
                      </span>
                      <StatusLabel status={effective} expiringSoon={expSoon} daysLeft={daysLeft} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
