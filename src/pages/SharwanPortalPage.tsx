import { useCallback, useEffect, useState } from 'react';
import {
  Calculator,
  CalendarDays,
  Loader2,
  LogOut,
  Menu,
  Package,
  Save,
  Wallet,
  X,
} from 'lucide-react';
import { formatDisplayDate, formatPKR, getTodayStr } from '../lib/dateUtils';
import { fetchSharwanData, saveSharwanData } from '../services/gymService';
import { StockTab } from '../types/gym';
import { StockPage } from './StockPage';

type SharwanNav = 'stock' | 'amounts' | 'calculations';

interface SharwanPortalPageProps {
  onExitPortal: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function SharwanPortalPage({ onExitPortal, onNotify }: SharwanPortalPageProps) {
  const todayStr = getTodayStr();
  const [activeNav, setActiveNav] = useState<SharwanNav>('calculations');
  const [stockTab, setStockTab] = useState<StockTab>('current-stock');
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [mobileOpen, setMobileOpen] = useState<boolean>(
    () => typeof window !== 'undefined' && window.innerWidth < 1024
  );

  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);

  const [yesterdayAmount, setYesterdayAmount] = useState<string>('0');
  const [todayAmount, setTodayAmount] = useState<string>('0');
  const [amountWithStaff, setAmountWithStaff] = useState<string>('0');
  const [drinksWaterCash, setDrinksWaterCash] = useState<number>(0);
  const [drinksWaterScan, setDrinksWaterScan] = useState<number>(0);
  const [sharwanExpense, setSharwanExpense] = useState<string>('0');
  const [expenseNote, setExpenseNote] = useState<string>('');

  const loadSharwan = useCallback(
    (date: string) => {
      setLoading(true);
      fetchSharwanData(date)
        .then((res) => {
          setYesterdayAmount(String(res.yesterdayAmount ?? 0));
          setTodayAmount(String(res.todayAmount ?? 0));
          setAmountWithStaff(String(res.amountWithStaff ?? 0));
          setDrinksWaterCash(Number(res.drinksWaterCash ?? 0));
          setDrinksWaterScan(Number(res.drinksWaterScan ?? 0));
          setSharwanExpense(String(res.sharwanExpense ?? 0));
          setExpenseNote(res.expenseNote || '');
        })
        .catch((err) => {
          onNotify('error', 'Failed to load Sharwan data', err instanceof Error ? err.message : String(err));
        })
        .finally(() => setLoading(false));
    },
    [onNotify]
  );

  useEffect(() => {
    loadSharwan(selectedDate);
  }, [selectedDate, loadSharwan]);

  const parsedYesterday = Number(yesterdayAmount) || 0;
  const parsedToday = Number(todayAmount) || 0;
  const parsedStaff = Number(amountWithStaff) || 0;
  const parsedExpense = Math.max(0, Number(sharwanExpense) || 0);

  // Scan is display-only (NOT added or subtracted)
  const grandTotal =
    Math.round((parsedYesterday + parsedToday + parsedStaff - drinksWaterCash - parsedExpense) * 100) /
    100;

  const handleSave = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSaving(true);
    try {
      const res = await saveSharwanData({
        date: selectedDate,
        yesterdayAmount: parsedYesterday,
        todayAmount: parsedToday,
        amountWithStaff: parsedStaff,
        sharwanExpense: parsedExpense,
        expenseNote: expenseNote.trim(),
      });
      setDrinksWaterCash(res.drinksWaterCash);
      setDrinksWaterScan(res.drinksWaterScan);
      onNotify(
        'success',
        'Sharwan Record Saved',
        `Amount with Sharwan updated to ${formatPKR(res.grandTotal)}.`
      );
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const navItems: {
    id: SharwanNav;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'stock', label: 'Stock', icon: Package },
    { id: 'amounts', label: 'Amounts', icon: Wallet },
    { id: 'calculations', label: 'Calculations', icon: Calculator },
  ];

  const sidebarContent = (
    <div className="flex flex-col h-full w-68 bg-gradient-to-b from-[#0A1124] to-[#060B18] border-r border-blue-400/15">
      <div className="flex items-center justify-between px-4 h-16 border-b border-blue-400/15 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/logo.jpg"
            alt="Tough Gym Fitness Logo"
            className="w-10 h-10 rounded-xl object-cover border border-blue-400/40 shadow-md shadow-blue-600/25 shrink-0"
          />
          <div className="min-w-0">
            <span className="block font-display font-bold text-sm text-white truncate">
              Tough Gym Fitness
            </span>
            <span className="block text-[10px] font-mono uppercase tracking-wider text-sky-300/80">
              Sharwan Portal
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-zinc-400 hover:text-white rounded-md cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Sharwan Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveNav(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                active
                  ? 'bg-gradient-to-r from-blue-600/30 to-sky-500/10 border-blue-400/40 text-white shadow-sm'
                  : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-blue-500/10'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="pt-3 mt-3 border-t border-blue-400/15">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onExitPortal();
            }}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-md shadow-blue-600/25 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>Switch Dashboard</span>
          </button>
        </div>
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#060B18] gym-backdrop text-slate-100 flex">
      <aside className="hidden lg:block shrink-0">{sidebarContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full">{sidebarContent}</aside>
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-blue-400/15 bg-[#080F22]/90 backdrop-blur-md flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-zinc-300 hover:text-white rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-white font-display truncate">
              Sharwan · {activeNav === 'stock' ? 'Stock' : activeNav === 'amounts' ? 'Amounts' : 'Calculations'}
            </h1>
          </div>

          <div className="flex items-center gap-2 bg-[#0B1224] border border-blue-400/15 rounded-xl px-3 py-1.5 shrink-0">
            <CalendarDays className="w-4 h-4 text-sky-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-mono text-white focus:outline-none"
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {activeNav === 'stock' && (
            <StockPage
              role="admin"
              activeTab={stockTab}
              onTabChange={setStockTab}
              onNotify={onNotify}
            />
          )}

          {activeNav === 'amounts' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-white font-display tracking-tight">
                  Amounts
                </h2>
                <p className="text-sm text-zinc-400 mt-0.5">
                  Balances for {formatDisplayDate(selectedDate)} (Amount with Sharwan auto-syncs from Calculations Grand Total).
                </p>
              </div>

              {loading ? (
                <div className="gym-card rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Loading balances...</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="gym-card rounded-2xl p-6 space-y-3 border border-sky-400/30 bg-sky-500/[0.04]">
                    <p className="text-xs font-semibold uppercase tracking-wider text-sky-300">
                      Amount with Staff
                    </p>
                    <p className="text-3xl font-bold font-mono text-white">
                      {formatPKR(parsedStaff)}
                    </p>
                    <div className="pt-2">
                      <label htmlFor="sh-amt-staff" className="block text-[11px] text-zinc-400 mb-1">
                        Update Amount with Staff (RM)
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="sh-amt-staff"
                          type="number"
                          step="0.01"
                          value={amountWithStaff}
                          onChange={(e) => setAmountWithStaff(e.target.value)}
                          className="flex-1 px-3 py-2 text-sm font-mono bg-[#060B18] border border-blue-400/20 rounded-xl text-white"
                        />
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSave()}
                          className="px-4 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 rounded-xl cursor-pointer"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>

                  <div
                    className={`gym-card rounded-2xl p-6 space-y-3 border ${
                      grandTotal < 0
                        ? 'border-red-500/40 bg-red-500/[0.06]'
                        : 'border-emerald-400/40 bg-emerald-500/[0.05]'
                    }`}
                  >
                    <p
                      className={`text-xs font-semibold uppercase tracking-wider ${
                        grandTotal < 0 ? 'text-red-300' : 'text-emerald-300'
                      }`}
                    >
                      Amount with Sharwan
                    </p>
                    <p
                      className={`text-3xl font-bold font-mono ${
                        grandTotal < 0 ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatPKR(grandTotal)}
                    </p>
                    <p className="text-xs text-zinc-400">
                      Automatically synced with Calculations Grand Total (including negative values).
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeNav === 'calculations' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-2xl font-bold text-white font-display tracking-tight">
                  Calculations — {formatDisplayDate(selectedDate)}
                </h2>
                <p className="text-sm text-zinc-400 mt-0.5">
                  Grand Total automatically updates <strong className="text-white">Amount with Sharwan</strong> (positive or negative).
                </p>
              </div>

              {loading ? (
                <div className="gym-card rounded-xl p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Loading calculations...</span>
                </div>
              ) : (
                <form onSubmit={handleSave} className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="gym-card rounded-xl p-4 space-y-2">
                      <label htmlFor="sh-yesterday" className="block text-xs font-semibold text-zinc-300">
                        Yesterday Amount with Sharwan (RM)
                      </label>
                      <input
                        id="sh-yesterday"
                        type="number"
                        step="0.01"
                        value={yesterdayAmount}
                        onChange={(e) => setYesterdayAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/20 rounded-xl text-white focus:outline-none focus:border-blue-400"
                      />
                    </div>

                    <div className="gym-card rounded-xl p-4 space-y-2">
                      <label htmlFor="sh-today" className="block text-xs font-semibold text-zinc-300">
                        Today Amount with Sharwan (RM)
                      </label>
                      <input
                        id="sh-today"
                        type="number"
                        step="0.01"
                        value={todayAmount}
                        onChange={(e) => setTodayAmount(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/20 rounded-xl text-white focus:outline-none focus:border-blue-400"
                      />
                    </div>

                    <div className="gym-card rounded-xl p-4 space-y-2">
                      <label htmlFor="sh-staff" className="block text-xs font-semibold text-zinc-300">
                        Amount with Staff (RM)
                      </label>
                      <input
                        id="sh-staff"
                        type="number"
                        step="0.01"
                        value={amountWithStaff}
                        onChange={(e) => setAmountWithStaff(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/20 rounded-xl text-white focus:outline-none focus:border-blue-400"
                      />
                    </div>

                    <div className="gym-card rounded-xl p-4 space-y-2 border border-red-500/25 bg-red-500/[0.03]">
                      <p className="text-xs font-semibold text-red-300">
                        Drinks &amp; Water Sold Today by Cash (Minus)
                      </p>
                      <p className="text-2xl font-bold font-mono text-red-400">
                        − {formatPKR(drinksWaterCash)}
                      </p>
                      <p className="text-[11px] text-zinc-400">Auto-synced from Payments</p>
                    </div>

                    <div className="gym-card rounded-xl p-4 space-y-2 border border-sky-500/25 bg-sky-500/[0.03]">
                      <p className="text-xs font-semibold text-sky-300">
                        Drinks &amp; Water Sold Today by Scan (Display Only)
                      </p>
                      <p className="text-2xl font-bold font-mono text-sky-300">
                        {formatPKR(drinksWaterScan)}
                      </p>
                      <p className="text-[11px] text-zinc-400">Not added or subtracted from Grand Total</p>
                    </div>

                    <div className="gym-card rounded-xl p-4 space-y-2 border border-red-500/25 bg-red-500/[0.03]">
                      <label htmlFor="sh-exp" className="block text-xs font-semibold text-red-300">
                        Sharwan Expense (RM — Minus)
                      </label>
                      <input
                        id="sh-exp"
                        type="number"
                        step="0.01"
                        min="0"
                        value={sharwanExpense}
                        onChange={(e) => setSharwanExpense(e.target.value)}
                        className="w-full px-3.5 py-2 text-sm font-mono bg-[#060B18] border border-red-500/25 rounded-xl text-white focus:outline-none focus:border-red-400"
                      />
                      <input
                        type="text"
                        value={expenseNote}
                        onChange={(e) => setExpenseNote(e.target.value)}
                        placeholder="Expense note (optional)"
                        className="w-full px-3 py-1.5 text-xs bg-[#060B18] border border-blue-400/15 rounded-lg text-white placeholder:text-zinc-500"
                      />
                    </div>
                  </div>

                  {/* Grand Total Banner */}
                  <div
                    className={`gym-card rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border ${
                      grandTotal < 0
                        ? 'border-red-500/40 bg-red-500/[0.06]'
                        : 'border-emerald-400/40 bg-emerald-500/[0.05]'
                    }`}
                  >
                    <div>
                      <p className="text-xs uppercase tracking-wider text-zinc-300">
                        Grand Total (Auto-Synced to Amount with Sharwan)
                      </p>
                      <p
                        className={`text-3xl font-bold font-mono mt-1 ${
                          grandTotal < 0 ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {formatPKR(grandTotal)}
                      </p>
                      <p className="text-[11px] text-zinc-400 mt-1 font-mono">
                        {formatPKR(parsedYesterday)} + {formatPKR(parsedToday)} + {formatPKR(parsedStaff)} − {formatPKR(drinksWaterCash)} − {formatPKR(parsedExpense)}
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-xl shadow-md shadow-blue-600/25 cursor-pointer disabled:opacity-50"
                    >
                      {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                      <span>Save Calculation</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
