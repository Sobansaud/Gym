import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarCheck,
  CalendarDays,
  Loader2,
  Phone,
  QrCode,
  Search,
  UserCheck,
} from 'lucide-react';
import { formatPKR, getTodayStr } from '../lib/dateUtils';
import { subscribeWalkIns } from '../services/gymService';
import {
  AttendanceSectionTab,
  Member,
  UserRole,
  WalkInCustomer,
} from '../types/gym';
import { AttendanceHubPage } from './AttendanceHubPage';

interface AttendanceSectionPageProps {
  role: UserRole;
  activeTab: AttendanceSectionTab;
  onTabChange: (tab: AttendanceSectionTab) => void;
  members: Member[];
  adminUid: string;
  onOpenMemberProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function AttendanceSectionPage({
  role,
  activeTab,
  onTabChange,
  members,
  adminUid,
  onOpenMemberProfile,
  onNotify,
}: AttendanceSectionPageProps) {
  const todayStr = getTodayStr();
  const [walkInDate, setWalkInDate] = useState<string>(todayStr);
  const [walkIns, setWalkIns] = useState<WalkInCustomer[]>([]);
  const [walkInsLoading, setWalkInsLoading] = useState<boolean>(true);
  const [walkInSearch, setWalkInSearch] = useState<string>('');

  const effectiveDate = role === 'staff' ? todayStr : walkInDate;

  useEffect(() => {
    setWalkInsLoading(true);
    const unsub = subscribeWalkIns(
      effectiveDate,
      (items) => {
        setWalkIns(items);
        setWalkInsLoading(false);
      },
      (err) => {
        setWalkInsLoading(false);
        onNotify('error', 'Failed to load walk-ins', err.message);
      }
    );
    return () => unsub();
  }, [effectiveDate, onNotify]);

  const walkInSummary = useMemo(() => {
    let cash = 0;
    let scan = 0;
    walkIns.forEach((w) => {
      if (w.paymentMethod === 'Scan') scan++;
      else cash++;
    });
    return { total: walkIns.length, cash, scan };
  }, [walkIns]);

  const filteredWalkIns = useMemo(() => {
    const q = walkInSearch.trim().toLowerCase();
    if (!q) return walkIns;
    return walkIns.filter(
      (w) =>
        w.customerName.toLowerCase().includes(q) ||
        w.phone.toLowerCase().includes(q)
    );
  }, [walkIns, walkInSearch]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-bold text-white font-display tracking-tight">
          Attendance Desk
        </h2>
        <p className="text-sm text-zinc-400 mt-0.5">
          Tick daily member attendance and view today&apos;s walk-in customers.
        </p>
      </div>

      {/* 2 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-blue-400/15 pb-3">
        <button
          type="button"
          onClick={() => onTabChange('members-attendance')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'members-attendance'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>Members Attendance</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('walk-in-customers')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
            activeTab === 'walk-in-customers'
              ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
              : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Walk-in Customers Today</span>
          <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/15">
            {walkInSummary.total}
          </span>
        </button>
      </div>

      {/* TAB A: Members Attendance (Everyday Tick) */}
      {activeTab === 'members-attendance' && (
        <AttendanceHubPage
          members={members}
          adminUid={adminUid}
          onOpenMemberProfile={onOpenMemberProfile}
          onNotify={onNotify}
        />
      )}

      {/* TAB B: Walk-in Customers Today (Read-only synced display) */}
      {activeTab === 'walk-in-customers' && (
        <div className="space-y-5">
          {/* Date (Admin only) & Summary Strip */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {role === 'admin' ? (
              <div className="flex items-center gap-2.5 bg-[#0B1224] border border-blue-400/15 rounded-xl px-3.5 py-2 self-start">
                <CalendarDays className="w-4 h-4 text-zinc-300" />
                <input
                  type="date"
                  value={walkInDate}
                  onChange={(e) => setWalkInDate(e.target.value)}
                  className="bg-transparent text-sm font-mono text-white focus:outline-none"
                  aria-label="Walk-in date"
                />
                {walkInDate !== todayStr && (
                  <button
                    type="button"
                    onClick={() => setWalkInDate(todayStr)}
                    className="text-xs font-medium text-zinc-300 hover:underline cursor-pointer"
                  >
                    Today
                  </button>
                )}
              </div>
            ) : (
              <div className="text-xs font-mono text-zinc-400 bg-[#0B1224] border border-blue-400/15 rounded-xl px-3.5 py-2 self-start">
                Today: {todayStr}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3">
              <div className="gym-card rounded-xl px-4 py-2.5">
                <p className="text-[11px] text-zinc-400">Walk-ins</p>
                <p className="text-lg font-bold font-mono tabular-nums text-white">
                  {walkInSummary.total}
                </p>
              </div>
              <div className="gym-card rounded-xl px-4 py-2.5">
                <p className="text-[11px] text-zinc-400">Paid by Cash</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-400">
                  {walkInSummary.cash}
                </p>
              </div>
              <div className="gym-card rounded-xl px-4 py-2.5">
                <p className="text-[11px] text-zinc-400">Paid by Scan</p>
                <p className="text-lg font-bold font-mono tabular-nums text-zinc-200">
                  {walkInSummary.scan}
                </p>
              </div>
            </div>
          </div>

          {/* Search & Walk-in List */}
          <div className="space-y-3">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={walkInSearch}
                onChange={(e) => setWalkInSearch(e.target.value)}
                placeholder="Search walk-in by name or phone..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-[#0B1224] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="gym-card rounded-xl overflow-hidden">
              {walkInsLoading ? (
                <div className="p-10 flex items-center justify-center gap-2 text-sm text-zinc-400">
                  <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
                  <span>Loading walk-in customers...</span>
                </div>
              ) : filteredWalkIns.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <UserCheck className="w-9 h-9 text-zinc-600 mx-auto" />
                  <p className="text-sm font-medium text-white">No walk-in customers recorded</p>
                  <p className="text-xs text-zinc-400">
                    Walk-in customers added from the Payments page will appear here automatically.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/8">
                  {filteredWalkIns.map((item) => (
                    <div
                      key={item.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                    >
                      <div className="flex flex-wrap items-center gap-3 min-w-0">
                        <span className="text-sm font-semibold text-white">
                          {item.customerName}
                        </span>
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-300">
                          <Phone className="w-3 h-3 text-zinc-500" />
                          {item.phone}
                        </span>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border self-start sm:self-auto ${
                          item.paymentMethod === 'Scan'
                            ? 'bg-white/5 text-zinc-200 border-white/15'
                            : 'bg-white/5 text-emerald-300 border-white/15'
                        }`}
                      >
                        {item.paymentMethod === 'Scan' ? (
                          <QrCode className="w-3 h-3" />
                        ) : (
                          <Banknote className="w-3 h-3" />
                        )}
                        <span>
                          Paid by {item.paymentMethod} · {formatPKR(item.amount)}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
