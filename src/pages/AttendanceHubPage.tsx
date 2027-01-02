import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  CalendarDays,
  Check,
  Eraser,
  Loader2,
  Search,
  X,
} from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  getMemberDisplayName,
  getTodayStr,
} from '../lib/dateUtils';
import {
  clearMemberAttendance,
  markMemberAttendance,
  subscribePendingPayments,
  subscribeTodayAttendance,
} from '../services/gymService';
import { AttendanceRecord, AttendanceStatus, Member, PendingPayment } from '../types/gym';
import { StatusLabel } from '../components/StatusLabel';

interface AttendanceHubPageProps {
  members: Member[];
  adminUid: string;
  onOpenMemberProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function AttendanceHubPage({
  members,
  adminUid,
  onOpenMemberProfile,
  onNotify,
}: AttendanceHubPageProps) {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayStr());
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [filterMode, setFilterMode] = useState<'all' | 'Present' | 'Absent' | 'Unmarked'>('all');
  const [dayRecords, setDayRecords] = useState<AttendanceRecord[]>([]);
  const [optimisticMap, setOptimisticMap] = useState<Record<string, AttendanceStatus | null>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [pendingPayments, setPendingPayments] = useState<PendingPayment[]>([]);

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

  useEffect(() => {
    if (!selectedDate) return;
    setLoading(true);
    setOptimisticMap({});
    const unsub = subscribeTodayAttendance(
      selectedDate,
      (records) => {
        setDayRecords(records);
        setOptimisticMap({});
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        onNotify('error', 'Failed to load attendance', err.message);
      }
    );
    return () => unsub();
  }, [selectedDate]);

  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceStatus>();
    dayRecords.forEach((r) => map.set(r.memberId, r.status));
    Object.entries(optimisticMap).forEach(([id, val]) => {
      if (val === null) map.delete(id);
      else map.set(id, val);
    });
    return map;
  }, [dayRecords, optimisticMap]);

  const persistedSet = useMemo(() => {
    const s = new Set<string>();
    dayRecords.forEach((r) => s.add(r.memberId));
    return s;
  }, [dayRecords]);

  const activeMembers = useMemo(() => {
    const todayStr = getTodayStr();
    return members.filter(
      (m) => computeEffectiveStatus(m.renewalDate, m.status, todayStr) !== 'Expired'
    );
  }, [members]);

  const summary = useMemo(() => {
    let present = 0;
    let absent = 0;
    activeMembers.forEach((m) => {
      const status = recordMap.get(m.memberId);
      if (status === 'Present') present++;
      else absent++;
    });
    return { present, absent, total: activeMembers.length };
  }, [activeMembers, recordMap]);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return activeMembers.filter((m) => {
      if (q) {
        const match =
          m.fullName.toLowerCase().includes(q) ||
          m.memberId.toLowerCase().includes(q) ||
          m.phone.toLowerCase().includes(q);
        if (!match) return false;
      }
      const status = recordMap.get(m.memberId);
      if (filterMode === 'Present') return status === 'Present';
      if (filterMode === 'Absent') return status !== 'Present';
      return true;
    });
  }, [activeMembers, searchTerm, filterMode, recordMap]);

  const handleMark = async (member: Member, status: AttendanceStatus) => {
    const existed = persistedSet.has(member.memberId);
    setOptimisticMap((prev) => ({ ...prev, [member.memberId]: status }));
    try {
      await markMemberAttendance(member.memberId, selectedDate, status, '', adminUid, existed);
      onNotify(
        'success',
        `Marked ${status}`,
        `${member.fullName} marked ${status.toLowerCase()} for ${formatDisplayDate(selectedDate)}.`
      );
    } catch (err) {
      setOptimisticMap((prev) => {
        const next = { ...prev };
        delete next[member.memberId];
        return next;
      });
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleClear = async (member: Member) => {
    setOptimisticMap((prev) => ({ ...prev, [member.memberId]: null }));
    try {
      await clearMemberAttendance(member.memberId, selectedDate);
      onNotify('info', 'Record Cleared', `Removed attendance mark for ${member.fullName}.`);
    } catch (err) {
      setOptimisticMap((prev) => {
        const next = { ...prev };
        delete next[member.memberId];
        return next;
      });
      onNotify('error', 'Clear Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const todayStr = getTodayStr();

  return (
    <div className="space-y-6">
      {/* Header & Date Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Daily Attendance Roll Call
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Mark daily Present/Absent status or click any member to open their monthly calendar.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <input
            type="date"
            aria-label="Attendance Date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value || todayStr)}
            className="px-3.5 py-2 text-sm font-mono bg-[#12141A] border border-white/15 rounded-lg text-white focus:outline-none focus:border-cyan-500"
          />
          {selectedDate !== todayStr && (
            <button
              type="button"
              onClick={() => setSelectedDate(todayStr)}
              className="px-3 py-2 text-xs font-medium text-cyan-400 bg-cyan-500/10 border border-cyan-500/25 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Today
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip (Present & Absent clickable filters, Total Members unclickable) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setFilterMode((prev) => (prev === 'Present' ? 'all' : 'Present'))}
          className={`text-left rounded-xl p-4 flex sm:block items-center justify-between transition-all cursor-pointer border ${
            filterMode === 'Present'
              ? 'bg-emerald-500/15 border-emerald-400/70 shadow-sm'
              : 'bg-[#12141A] border-blue-400/15 hover:border-emerald-400/40'
          }`}
        >
          <p className="text-xs text-slate-300">
            Present · {formatDisplayDate(selectedDate)}
            {filterMode === 'Present' ? ' (Active)' : ''}
          </p>
          <p className="text-2xl font-bold text-emerald-400 font-mono tabular-nums sm:mt-1">
            {summary.present}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setFilterMode((prev) => (prev === 'Absent' ? 'all' : 'Absent'))}
          className={`text-left rounded-xl p-4 flex sm:block items-center justify-between transition-all cursor-pointer border ${
            filterMode === 'Absent'
              ? 'bg-red-500/15 border-red-400/70 shadow-sm'
              : 'bg-[#12141A] border-blue-400/15 hover:border-red-400/40'
          }`}
        >
          <p className="text-xs text-slate-300">
            Absent / Unmarked · {formatDisplayDate(selectedDate)}
            {filterMode === 'Absent' ? ' (Active)' : ''}
          </p>
          <p className="text-2xl font-bold text-red-400 font-mono tabular-nums sm:mt-1">
            {summary.absent}
          </p>
        </button>
        <button
          type="button"
          onClick={() => setFilterMode('all')}
          className={`bg-[#12141A] border rounded-xl p-4 flex sm:block items-center justify-between text-left cursor-pointer transition-all ${
            filterMode === 'all'
              ? 'border-cyan-400/50 ring-1 ring-cyan-400/30'
              : 'border-blue-400/15 hover:border-blue-400/35'
          }`}
        >
          <p className="text-xs text-slate-400">Total Members</p>
          <p className="text-2xl font-bold text-slate-200 font-mono tabular-nums sm:mt-1">
            {summary.total}
          </p>
        </button>
      </div>

      {/* Filters */}
      <div className="bg-[#12141A] border border-blue-400/15 rounded-xl p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search member by name, ID, or phone..."
            className="w-full pl-10 pr-3.5 py-2 text-sm bg-[#090E17] border border-blue-500/70 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-blue-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', 'Present', 'Absent'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilterMode(mode)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                filterMode === mode
                  ? 'bg-cyan-500 text-white'
                  : 'bg-[#090E17] text-slate-400 hover:text-slate-200 border border-white/8'
              }`}
            >
              {mode === 'all' ? 'All Members' : mode}
            </button>
          ))}
        </div>
      </div>

      {/* Roll Call List */}
      <div className="bg-[#12141A] border border-blue-400/15 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 flex items-center justify-center">
            <Loader2 className="w-6 h-6 text-cyan-400 animate-spin" />
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <CalendarCheck className="w-8 h-8 text-gray-600 mx-auto" />
            <p className="text-sm text-slate-400">No members match the selected filter.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {filteredMembers.map((member) => {
              const status = recordMap.get(member.memberId);
              const effStatus = computeEffectiveStatus(member.renewalDate, member.status, todayStr);

              return (
                <div
                  key={member.memberId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-white/[0.02]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => onOpenMemberProfile(member.memberId)}
                          className="text-sm font-semibold text-white hover:text-cyan-400 text-left cursor-pointer transition-colors"
                        >
                          {getMemberDisplayName(member.fullName, member.startDate)}
                        </button>
                        <span className="text-xs font-mono text-cyan-300">{member.memberId}</span>
                        <StatusLabel status={effStatus} />
                        {(() => {
                          let pct = 25;
                          if (member.doorAccess && member.doorAccess !== 'Not Yet') pct += 25;
                          if (member.hasIdCard) pct += 25;
                          if (member.profilePicture) pct += 25;
                          const pendingAmt = pendingByMember.get(member.memberId) || 0;
                          return (
                            <>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border ${
                                  pct === 100
                                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
                                    : 'bg-amber-500/15 text-amber-300 border-amber-400/30'
                                }`}
                              >
                                Profile {pct}% Complete
                              </span>
                              {pct < 100 && (
                                <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-rose-500/15 text-rose-300 border-rose-400/30">
                                  Incomplete Profile
                                </span>
                              )}
                              {pendingAmt > 0 && (
                                <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-semibold rounded-full border bg-amber-500/20 text-amber-200 border-amber-400/40 font-mono">
                                  Pending: {pendingAmt} RM
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">{member.phone}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMark(member, 'Present')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        status === 'Present'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-[#1B1E26] text-slate-300 hover:bg-emerald-600/20 hover:text-emerald-300 border border-blue-400/15'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Present</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleMark(member, 'Absent')}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        status === 'Absent'
                          ? 'bg-red-600 text-white'
                          : 'bg-[#1B1E26] text-slate-300 hover:bg-red-600/20 hover:text-red-300 border border-blue-400/15'
                      }`}
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Absent</span>
                    </button>

                    {status && (
                      <button
                        type="button"
                        onClick={() => handleClear(member)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:text-slate-200 bg-[#090E17] border border-blue-400/15 cursor-pointer"
                        title="Clear attendance mark"
                      >
                        <Eraser className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onOpenMemberProfile(member.memberId)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/25 cursor-pointer whitespace-nowrap"
                    >
                      <CalendarDays className="w-3.5 h-3.5" />
                      <span>Monthly Calendar</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
