import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarCheck,
  CalendarDays,
  Loader2,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Save,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { formatDisplayDate, getTodayStr } from '../lib/dateUtils';
import {
  createWalkInCustomer,
  deleteWalkInCustomer,
  subscribeWalkIns,
  updateWalkInCustomer,
} from '../services/gymService';
import {
  AttendanceSectionTab,
  Member,
  WalkInCustomer,
  WalkInPaymentMethod,
} from '../types/gym';
import { AttendanceHubPage } from './AttendanceHubPage';

interface AttendanceSectionPageProps {
  activeTab: AttendanceSectionTab;
  onTabChange: (tab: AttendanceSectionTab) => void;
  members: Member[];
  adminUid: string;
  onOpenMemberProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function AttendanceSectionPage({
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

  // Add / Edit Walk-in form state
  const [editingWalkIn, setEditingWalkIn] = useState<WalkInCustomer | null>(null);
  const [customerName, setCustomerName] = useState<string>('');
  const [phone, setPhone] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<WalkInPaymentMethod>('Cash');
  const [amount, setAmount] = useState<string>('500');
  const [savingWalkIn, setSavingWalkIn] = useState<boolean>(false);

  useEffect(() => {
    setWalkInsLoading(true);
    const unsub = subscribeWalkIns(
      walkInDate,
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
  }, [walkInDate, onNotify]);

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

  const resetForm = () => {
    setEditingWalkIn(null);
    setCustomerName('');
    setPhone('');
    setPaymentMethod('Cash');
    setAmount('500');
  };

  const handleStartEdit = (item: WalkInCustomer) => {
    setEditingWalkIn(item);
    setCustomerName(item.customerName);
    setPhone(item.phone);
    setPaymentMethod(item.paymentMethod);
    setAmount(String(item.amount ?? 500));
  };

  const handleWalkInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = customerName.trim();
    const trimmedPhone = phone.trim();
    if (!trimmedName || !trimmedPhone) {
      onNotify('error', 'Missing Fields', 'Please enter both customer name and phone number.');
      return;
    }

    const amt = Math.max(0, Math.round(Number(amount) || 0));
    setSavingWalkIn(true);
    try {
      if (editingWalkIn) {
        await updateWalkInCustomer(editingWalkIn.id, {
          customerName: trimmedName,
          phone: trimmedPhone,
          paymentMethod,
          amount: amt,
          visitDate: walkInDate,
        });
        onNotify('success', 'Walk-in Updated', `${trimmedName} updated (${paymentMethod}).`);
      } else {
        await createWalkInCustomer({
          customerName: trimmedName,
          phone: trimmedPhone,
          paymentMethod,
          amount: amt,
          visitDate: walkInDate,
        });
        onNotify('success', 'Walk-in Added', `${trimmedName} added (${paymentMethod}).`);
      }
      resetForm();
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingWalkIn(false);
    }
  };

  const handleDeleteWalkIn = async (item: WalkInCustomer) => {
    try {
      await deleteWalkInCustomer(item.id);
      if (editingWalkIn?.id === item.id) {
        resetForm();
      }
      onNotify('info', 'Walk-in Removed', `${item.customerName} was removed.`);
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-bold text-white font-display tracking-tight">
          Attendance Desk
        </h2>
        <p className="text-sm text-slate-400 mt-0.5">
          Tick daily member attendance and log today&apos;s walk-in customers with Cash or Scan payment.
        </p>
      </div>

      {/* 2 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        <button
          type="button"
          onClick={() => onTabChange('members-attendance')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
            activeTab === 'members-attendance'
              ? 'bg-cyan-500 text-white shadow-md shadow-cyan-500/20'
              : 'bg-[#0F172A] text-slate-300 hover:text-white border border-white/10'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>Members Attendance</span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange('walk-in-customers')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer ${
            activeTab === 'walk-in-customers'
              ? 'bg-cyan-500 text-white shadow-md shadow-cyan-500/20'
              : 'bg-[#0F172A] text-slate-300 hover:text-white border border-white/10'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Walk-in Customers Today</span>
          <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/25">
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

      {/* TAB B: Walk-in Customers Today (Add / Edit with Name, Phone, Cash/Scan) */}
      {activeTab === 'walk-in-customers' && (
        <div className="space-y-5">
          {/* Date & Summary Strip */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 bg-[#0F172A] border border-white/10 rounded-xl px-3.5 py-2 self-start">
              <CalendarDays className="w-4 h-4 text-cyan-400" />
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
                  className="text-xs font-medium text-cyan-400 hover:underline cursor-pointer"
                >
                  Today
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="gym-card rounded-xl px-4 py-2.5">
                <p className="text-[11px] text-slate-400">Walk-ins</p>
                <p className="text-lg font-bold font-mono tabular-nums text-white">
                  {walkInSummary.total}
                </p>
              </div>
              <div className="gym-card rounded-xl px-4 py-2.5">
                <p className="text-[11px] text-emerald-400">Paid by Cash</p>
                <p className="text-lg font-bold font-mono tabular-nums text-emerald-400">
                  {walkInSummary.cash}
                </p>
              </div>
              <div className="gym-card rounded-xl px-4 py-2.5">
                <p className="text-[11px] text-zinc-300">Paid by Scan</p>
                <p className="text-lg font-bold font-mono tabular-nums text-zinc-300">
                  {walkInSummary.scan}
                </p>
              </div>
            </div>
          </div>

          {/* Add / Edit Walk-in Form */}
          <form
            onSubmit={handleWalkInSubmit}
            className="gym-card rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white font-display">
                {editingWalkIn
                  ? `Edit Walk-in Customer · ${editingWalkIn.customerName}`
                  : `Add Walk-in Customer (${formatDisplayDate(walkInDate)})`}
              </h3>
              {editingWalkIn && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Cancel Edit</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
              <div className="md:col-span-3">
                <label htmlFor="walkin-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Customer Name *
                </label>
                <input
                  id="walkin-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Bilal Ahmed"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-white/10 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="md:col-span-3">
                <label htmlFor="walkin-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Phone Number *
                </label>
                <input
                  id="walkin-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#090F1D] border border-white/10 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="walkin-amount" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Amount (RPM) *
                </label>
                <input
                  id="walkin-amount"
                  type="number"
                  min={0}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="md:col-span-2">
                <label htmlFor="walkin-payment" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Paid By *
                </label>
                <select
                  id="walkin-payment"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as WalkInPaymentMethod)}
                  className="w-full px-3 py-2.5 text-sm bg-[#090F1D] border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="Cash">Cash</option>
                  <option value="Scan">Scan</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={savingWalkIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                >
                  {savingWalkIn ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : editingWalkIn ? (
                    <Save className="w-4 h-4" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>{editingWalkIn ? 'Update' : 'Add'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Search & Walk-in List */}
          <div className="space-y-3">
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={walkInSearch}
                onChange={(e) => setWalkInSearch(e.target.value)}
                placeholder="Search walk-in by name or phone..."
                className="w-full pl-10 pr-4 py-2 text-sm bg-[#0F172A] border border-white/10 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="gym-card rounded-2xl overflow-hidden">
              {walkInsLoading ? (
                <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-400">
                  <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
                  <span>Loading walk-in customers...</span>
                </div>
              ) : filteredWalkIns.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <UserCheck className="w-9 h-9 text-gray-600 mx-auto" />
                  <p className="text-sm font-medium text-white">No walk-in customers recorded</p>
                  <p className="text-xs text-slate-400">
                    Use the form above to add a walk-in customer with Cash or Scan payment.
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
                        <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-300">
                          <Phone className="w-3 h-3 text-slate-400" />
                          {item.phone}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                            item.paymentMethod === 'Scan'
                              ? 'bg-sky-500/15 text-zinc-200 border-sky-500/30'
                              : 'bg-white/5 text-zinc-200 border-white/15'
                          }`}
                        >
                          {item.paymentMethod === 'Scan' ? (
                            <QrCode className="w-3 h-3" />
                          ) : (
                            <Banknote className="w-3 h-3" />
                          )}
                          <span>Paid by {item.paymentMethod} · RPM {item.amount}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleStartEdit(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1E293B] hover:bg-[#273549] border border-white/10 rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-zinc-300" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWalkIn(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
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
