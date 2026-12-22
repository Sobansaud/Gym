import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarDays,
  Coins,
  CupSoda,
  Loader2,
  QrCode,
  TrendingUp,
} from 'lucide-react';
import { formatDisplayDate, formatPKR, getTodayStr } from '../lib/dateUtils';
import { fetchGrandTotal, GrandTotalPayload } from '../services/gymService';
import { GrandTotalTab } from '../types/gym';

interface GrandTotalPageProps {
  activeTab: GrandTotalTab;
  onTabChange: (tab: GrandTotalTab) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function GrandTotalPage({
  activeTab,
  onTabChange,
  onNotify,
}: GrandTotalPageProps) {
  const todayStr = getTodayStr();
  const [selectedDay, setSelectedDay] = useState<string>(todayStr);
  const [fromDate, setFromDate] = useState<string>(todayStr);
  const [toDate, setToDate] = useState<string>(todayStr);
  const [data, setData] = useState<GrandTotalPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const effectiveFrom = activeTab === 'grand-total-summary' ? fromDate : selectedDay;
  const effectiveTo = activeTab === 'grand-total-summary' ? toDate : selectedDay;

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchGrandTotal(effectiveFrom, effectiveTo)
      .then((res) => {
        if (active) {
          setData(res);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setLoading(false);
          onNotify('error', 'Failed to load grand total', err instanceof Error ? err.message : String(err));
        }
      });
    return () => {
      active = false;
    };
  }, [effectiveFrom, effectiveTo, onNotify]);

  const totals = useMemo(() => {
    const mp = data?.memberPayments || [];
    const wi = data?.walkIns || [];
    const bev = data?.beverageSales || [];

    const memberCash = mp.filter((p) => p.paymentMethod === 'Cash');
    const memberScan = mp.filter((p) => p.paymentMethod === 'Scan');
    const walkInCash = wi.filter((w) => w.paymentMethod === 'Cash');
    const walkInScan = wi.filter((w) => w.paymentMethod === 'Scan');
    const bevCash = bev.filter((b) => b.paymentMethod === 'Cash');
    const bevScan = bev.filter((b) => b.paymentMethod === 'Scan');

    const sum = (arr: { amount: number }[]) => arr.reduce((acc, r) => acc + (r.amount || 0), 0);

    const memberCashSum = sum(memberCash);
    const memberScanSum = sum(memberScan);
    const walkInCashSum = sum(walkInCash);
    const walkInScanSum = sum(walkInScan);
    const bevCashSum = sum(bevCash);
    const bevScanSum = sum(bevScan);

    const cashMembershipWalkIn = memberCashSum + walkInCashSum;
    const scanMembershipWalkIn = memberScanSum + walkInScanSum;
    const totalCashAll = cashMembershipWalkIn + bevCashSum;
    const totalScanAll = scanMembershipWalkIn + bevScanSum;
    const grandTotal = totalCashAll + totalScanAll;

    return {
      memberCash,
      memberScan,
      walkInCash,
      walkInScan,
      bevCash,
      bevScan,
      memberCashSum,
      memberScanSum,
      walkInCashSum,
      walkInScanSum,
      bevCashSum,
      bevScanSum,
      cashMembershipWalkIn,
      scanMembershipWalkIn,
      totalCashAll,
      totalScanAll,
      grandTotal,
    };
  }, [data]);

  const topCornerTotal = useMemo(() => {
    const dayTag = selectedDay === todayStr ? 'Today' : formatDisplayDate(selectedDay);
    if (activeTab === 'cash-membership-walkin') {
      return { label: `${dayTag} Cash (Members + Walk-in)`, amount: totals.cashMembershipWalkIn };
    }
    if (activeTab === 'scan-membership-walkin') {
      return { label: `${dayTag} Scan (Members + Walk-in)`, amount: totals.scanMembershipWalkIn };
    }
    if (activeTab === 'cash-drinks-proteins') {
      return { label: `${dayTag} Cash (Drinks & Proteins)`, amount: totals.bevCashSum };
    }
    if (activeTab === 'scan-drinks-proteins') {
      return { label: `${dayTag} Scan (Drinks & Proteins)`, amount: totals.bevScanSum };
    }
    return {
      label:
        fromDate === todayStr && toDate === todayStr
          ? 'Grand Total (Today)'
          : `Grand Total (${formatDisplayDate(fromDate)} – ${formatDisplayDate(toDate)})`,
      amount: totals.grandTotal,
    };
  }, [activeTab, totals, selectedDay, fromDate, toDate, todayStr]);

  const tabs: {
    id: GrandTotalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'cash-membership-walkin',
      label: 'A: Today Cash (Members + Walk-in)',
      icon: Banknote,
    },
    {
      id: 'scan-membership-walkin',
      label: 'B: Today Scan (Members + Walk-in)',
      icon: QrCode,
    },
    {
      id: 'cash-drinks-proteins',
      label: 'C: Today Cash (Drinks & Proteins)',
      icon: CupSoda,
    },
    {
      id: 'scan-drinks-proteins',
      label: 'D: Today Scan (Drinks & Proteins)',
      icon: QrCode,
    },
    {
      id: 'grand-total-summary',
      label: 'E: Grand Total (Today & Date Wise)',
      icon: TrendingUp,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header + Top Right Total */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Grand Total
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Synced daily and date-wise revenue across Membership Fees, Walk-ins, and Water / Drinks / Proteins.
          </p>
        </div>

        <div className="gym-card rounded-xl px-5 py-3 flex items-center gap-3 self-start md:self-auto">
          <Coins className="w-5 h-5 text-zinc-300 shrink-0" />
          <div>
            <p className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium">
              {topCornerTotal.label}
            </p>
            <p className="text-xl font-bold font-mono tabular-nums text-white">
              {formatPKR(topCornerTotal.amount)}
            </p>
          </div>
        </div>
      </div>

      {/* 5 Tabs (A - E) */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-zinc-100 text-zinc-950'
                  : 'bg-[#161920] text-zinc-300 hover:text-white border border-white/10'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Calendar Filter for Tabs A - D */}
      {activeTab !== 'grand-total-summary' && (
        <div className="gym-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarDays className="w-4 h-4 text-zinc-400" />
            <label htmlFor="gt-day" className="text-xs text-zinc-400">
              Select Date:
            </label>
            <input
              id="gt-day"
              type="date"
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-zinc-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedDay(todayStr)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-zinc-100 hover:bg-white text-zinc-950 rounded-lg transition-colors cursor-pointer"
          >
            Today
          </button>
        </div>
      )}

      {loading ? (
        <div className="gym-card rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
          <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
          <span>Calculating totals from PostgreSQL...</span>
        </div>
      ) : (
        <>
          {/* TAB A: Today Cash (Members + Walk-in) */}
          {activeTab === 'cash-membership-walkin' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Membership Fee Cash ({totals.memberCash.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-400">
                    {formatPKR(totals.memberCashSum)}
                  </span>
                </div>
                {totals.memberCash.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No membership cash payments today.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.memberCash.map((p) => (
                      <div key={p.id} className="px-5 py-3 flex items-center justify-between text-sm">
                        <div>
                          <span className="font-mono text-xs text-zinc-400 mr-2">{p.memberId}</span>
                          <span className="font-medium text-white">{p.fullName}</span>
                        </div>
                        <span className="font-mono font-semibold text-emerald-400">
                          {formatPKR(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Walk-in Fee Cash ({totals.walkInCash.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-400">
                    {formatPKR(totals.walkInCashSum)}
                  </span>
                </div>
                {totals.walkInCash.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No walk-in cash payments today.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.walkInCash.map((w) => (
                      <div key={w.id} className="px-5 py-3 flex items-center justify-between text-sm">
                        <div>
                          <span className="font-medium text-white">{w.customerName}</span>
                          <span className="font-mono text-xs text-zinc-400 ml-2">{w.phone}</span>
                        </div>
                        <span className="font-mono font-semibold text-emerald-400">
                          {formatPKR(w.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB B: Today Scan (Members + Walk-in) */}
          {activeTab === 'scan-membership-walkin' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Membership Fee Scan ({totals.memberScan.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-zinc-200">
                    {formatPKR(totals.memberScanSum)}
                  </span>
                </div>
                {totals.memberScan.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No membership scan payments today.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.memberScan.map((p) => (
                      <div key={p.id} className="px-5 py-3 flex items-center justify-between text-sm">
                        <div>
                          <span className="font-mono text-xs text-zinc-400 mr-2">{p.memberId}</span>
                          <span className="font-medium text-white">{p.fullName}</span>
                        </div>
                        <span className="font-mono font-semibold text-zinc-200">
                          {formatPKR(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Walk-in Fee Scan ({totals.walkInScan.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-zinc-200">
                    {formatPKR(totals.walkInScanSum)}
                  </span>
                </div>
                {totals.walkInScan.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No walk-in scan payments today.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.walkInScan.map((w) => (
                      <div key={w.id} className="px-5 py-3 flex items-center justify-between text-sm">
                        <div>
                          <span className="font-medium text-white">{w.customerName}</span>
                          <span className="font-mono text-xs text-zinc-400 ml-2">{w.phone}</span>
                        </div>
                        <span className="font-mono font-semibold text-zinc-200">
                          {formatPKR(w.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB C: Today Cash (Water, Drinks & Proteins) */}
          {activeTab === 'cash-drinks-proteins' && (
            <div className="gym-card rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">
                  Water, Drinks &amp; Proteins — Cash ({totals.bevCash.length})
                </span>
                <span className="text-sm font-mono font-bold text-emerald-400">
                  {formatPKR(totals.bevCashSum)}
                </span>
              </div>
              {totals.bevCash.length === 0 ? (
                <p className="p-6 text-xs text-zinc-400">No cash water, drinks, or protein sales today.</p>
              ) : (
                <div className="divide-y divide-white/8">
                  {totals.bevCash.map((b) => (
                    <div key={b.id} className="px-5 py-3 flex items-center justify-between text-sm">
                      <div>
                        <span className="text-xs font-mono text-zinc-400 mr-2">[{b.category}]</span>
                        <span className="font-medium text-white">{b.itemName}</span>
                        <span className="text-xs font-mono text-zinc-400 ml-2">× {b.quantity}</span>
                      </div>
                      <span className="font-mono font-semibold text-emerald-400">
                        {formatPKR(b.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB D: Today Scan (Water, Drinks & Proteins) */}
          {activeTab === 'scan-drinks-proteins' && (
            <div className="gym-card rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">
                  Water, Drinks &amp; Proteins — Scan ({totals.bevScan.length})
                </span>
                <span className="text-sm font-mono font-bold text-zinc-200">
                  {formatPKR(totals.bevScanSum)}
                </span>
              </div>
              {totals.bevScan.length === 0 ? (
                <p className="p-6 text-xs text-zinc-400">No scan water, drinks, or protein sales today.</p>
              ) : (
                <div className="divide-y divide-white/8">
                  {totals.bevScan.map((b) => (
                    <div key={b.id} className="px-5 py-3 flex items-center justify-between text-sm">
                      <div>
                        <span className="text-xs font-mono text-zinc-400 mr-2">[{b.category}]</span>
                        <span className="font-medium text-white">{b.itemName}</span>
                        <span className="text-xs font-mono text-zinc-400 ml-2">× {b.quantity}</span>
                      </div>
                      <span className="font-mono font-semibold text-zinc-200">
                        {formatPKR(b.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB E: Grand Total Today & Date Wise */}
          {activeTab === 'grand-total-summary' && (
            <div className="space-y-5">
              {/* Date Range Selector */}
              <div className="gym-card rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-zinc-400" />
                    <label htmlFor="gt-from" className="text-xs text-zinc-400">
                      From:
                    </label>
                    <input
                      id="gt-from"
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="px-3 py-1.5 text-xs font-mono bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-zinc-400"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="gt-to" className="text-xs text-zinc-400">
                      To:
                    </label>
                    <input
                      id="gt-to"
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="px-3 py-1.5 text-xs font-mono bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-zinc-400"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFromDate(todayStr);
                    setToDate(todayStr);
                  }}
                  className="px-3.5 py-1.5 text-xs font-semibold bg-zinc-100 hover:bg-white text-zinc-950 rounded-lg transition-colors cursor-pointer"
                >
                  Today
                </button>
              </div>

              {/* Breakdown Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Members Cash</p>
                  <p className="text-lg font-bold font-mono text-white">
                    {formatPKR(totals.memberCashSum)}
                  </p>
                  <p className="text-[11px] text-zinc-500">{totals.memberCash.length} payments</p>
                </div>

                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Members Scan</p>
                  <p className="text-lg font-bold font-mono text-white">
                    {formatPKR(totals.memberScanSum)}
                  </p>
                  <p className="text-[11px] text-zinc-500">{totals.memberScan.length} payments</p>
                </div>

                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Walk-in Cash</p>
                  <p className="text-lg font-bold font-mono text-white">
                    {formatPKR(totals.walkInCashSum)}
                  </p>
                  <p className="text-[11px] text-zinc-500">{totals.walkInCash.length} walk-ins</p>
                </div>

                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Walk-in Scan</p>
                  <p className="text-lg font-bold font-mono text-white">
                    {formatPKR(totals.walkInScanSum)}
                  </p>
                  <p className="text-[11px] text-zinc-500">{totals.walkInScan.length} walk-ins</p>
                </div>

                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Drinks &amp; Proteins Cash</p>
                  <p className="text-lg font-bold font-mono text-white">
                    {formatPKR(totals.bevCashSum)}
                  </p>
                  <p className="text-[11px] text-zinc-500">{totals.bevCash.length} sales</p>
                </div>

                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Drinks &amp; Proteins Scan</p>
                  <p className="text-lg font-bold font-mono text-white">
                    {formatPKR(totals.bevScanSum)}
                  </p>
                  <p className="text-[11px] text-zinc-500">{totals.bevScan.length} sales</p>
                </div>

                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Total Cash Collected</p>
                  <p className="text-lg font-bold font-mono text-emerald-400">
                    {formatPKR(totals.totalCashAll)}
                  </p>
                  <p className="text-[11px] text-zinc-500">All Cash sources</p>
                </div>

                <div className="gym-card rounded-xl p-4 space-y-1">
                  <p className="text-xs text-zinc-400">Total Scan Collected</p>
                  <p className="text-lg font-bold font-mono text-zinc-100">
                    {formatPKR(totals.totalScanAll)}
                  </p>
                  <p className="text-[11px] text-zinc-500">All Scan sources</p>
                </div>
              </div>

              {/* Overall Grand Total Banner */}
              <div className="gym-card rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs uppercase tracking-wider text-zinc-400">
                    Combined Grand Total ({formatDisplayDate(fromDate)} – {formatDisplayDate(toDate)})
                  </p>
                  <p className="text-3xl font-bold font-mono text-white mt-1">
                    {formatPKR(totals.grandTotal)}
                  </p>
                </div>
                <div className="text-xs font-mono text-zinc-300 space-y-1">
                  <div>Cash: {formatPKR(totals.totalCashAll)}</div>
                  <div>Scan: {formatPKR(totals.totalScanAll)}</div>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
