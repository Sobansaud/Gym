import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarDays,
  CupSoda,
  Droplets,
  Dumbbell,
  Loader2,
  Phone,
  Plus,
  QrCode,
  Trash2,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { formatDisplayDate, formatPKR, getTodayStr } from '../lib/dateUtils';
import {
  createBeverageSale,
  createMemberPayment,
  createWalkInCustomer,
  deleteBeverageSale,
  deleteMemberPayment,
  deleteWalkInCustomer,
  subscribeBeverageSales,
  subscribeMemberPayments,
  subscribeWalkIns,
} from '../services/gymService';
import {
  BeverageCategory,
  BeverageSale,
  Member,
  MemberPayment,
  PaymentsTab,
  WalkInCustomer,
} from '../types/gym';

interface PaymentsPageProps {
  activeTab: PaymentsTab;
  onTabChange: (tab: PaymentsTab) => void;
  members: Member[];
  onOpenMemberProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const DEFAULT_PRICES: Record<BeverageCategory, number> = {
  Water: 100,
  Drinks: 200,
  Proteins: 450,
};

export function PaymentsPage({
  activeTab,
  onTabChange,
  members,
  onOpenMemberProfile,
  onNotify,
}: PaymentsPageProps) {
  const todayStr = getTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [memberPayments, setMemberPayments] = useState<MemberPayment[]>([]);
  const [walkIns, setWalkIns] = useState<WalkInCustomer[]>([]);
  const [beverageSales, setBeverageSales] = useState<BeverageSale[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Beverage sub-option: Water | Drinks | Proteins
  const [bevCategory, setBevCategory] = useState<BeverageCategory>('Water');
  const [bevItemName, setBevItemName] = useState<string>('');
  const [bevQty, setBevQty] = useState<string>('1');
  const [bevAmount, setBevAmount] = useState<string>(String(DEFAULT_PRICES.Water));
  const [savingBev, setSavingBev] = useState<boolean>(false);

  // Add Member Payment form state
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [memberAmount, setMemberAmount] = useState<string>('4500');
  const [memberNote, setMemberNote] = useState<string>('');
  const [savingMemberPay, setSavingMemberPay] = useState<boolean>(false);

  // Add Walk-in Payment form state
  const [walkInName, setWalkInName] = useState<string>('');
  const [walkInPhone, setWalkInPhone] = useState<string>('');
  const [walkInAmount, setWalkInAmount] = useState<string>('500');
  const [savingWalkIn, setSavingWalkIn] = useState<boolean>(false);

  useEffect(() => {
    setLoading(true);
    let doneCount = 0;
    const markReady = () => {
      doneCount++;
      if (doneCount >= 3) setLoading(false);
    };

    const unsubPayments = subscribeMemberPayments(
      selectedDate,
      (items) => {
        setMemberPayments(items);
        markReady();
      },
      (err) => {
        markReady();
        onNotify('error', 'Failed to load member payments', err.message);
      }
    );

    const unsubWalkIns = subscribeWalkIns(
      selectedDate,
      (items) => {
        setWalkIns(items);
        markReady();
      },
      (err) => {
        markReady();
        onNotify('error', 'Failed to load walk-in payments', err.message);
      }
    );

    const unsubBev = subscribeBeverageSales(
      selectedDate,
      (items) => {
        setBeverageSales(items);
        markReady();
      },
      (err) => {
        markReady();
        onNotify('error', 'Failed to load water/drinks sales', err.message);
      }
    );

    return () => {
      unsubPayments();
      unsubWalkIns();
      unsubBev();
    };
  }, [selectedDate, onNotify]);

  useEffect(() => {
    if (!selectedMemberId && members.length > 0) {
      setSelectedMemberId(members[0].memberId);
      setMemberAmount(String(members[0].monthlyFee || 4500));
    }
  }, [members, selectedMemberId]);

  const handleMemberSelectChange = (id: string) => {
    setSelectedMemberId(id);
    const found = members.find((m) => m.memberId === id);
    if (found) {
      setMemberAmount(String(found.monthlyFee || 4500));
    }
  };

  const handleBevCategorySelect = (cat: BeverageCategory) => {
    setBevCategory(cat);
    setBevAmount(String(DEFAULT_PRICES[cat]));
  };

  const buckets = useMemo(() => {
    const membersCash = memberPayments.filter((p) => p.paymentMethod === 'Cash');
    const membersScan = memberPayments.filter((p) => p.paymentMethod === 'Scan');
    const walkInCash = walkIns.filter((w) => w.paymentMethod === 'Cash');
    const walkInScan = walkIns.filter((w) => w.paymentMethod === 'Scan');

    const bevCash = beverageSales.filter((b) => b.paymentMethod === 'Cash');
    const bevScan = beverageSales.filter((b) => b.paymentMethod === 'Scan');

    const bevCashByCat: Record<BeverageCategory, BeverageSale[]> = {
      Water: bevCash.filter((b) => b.category === 'Water'),
      Drinks: bevCash.filter((b) => b.category === 'Drinks'),
      Proteins: bevCash.filter((b) => b.category === 'Proteins'),
    };
    const bevScanByCat: Record<BeverageCategory, BeverageSale[]> = {
      Water: bevScan.filter((b) => b.category === 'Water'),
      Drinks: bevScan.filter((b) => b.category === 'Drinks'),
      Proteins: bevScan.filter((b) => b.category === 'Proteins'),
    };

    const sumPayments = (arr: MemberPayment[]) => arr.reduce((s, p) => s + (p.amount || 0), 0);
    const sumWalkIns = (arr: WalkInCustomer[]) => arr.reduce((s, w) => s + (w.amount || 0), 0);
    const sumBev = (arr: BeverageSale[]) => arr.reduce((s, b) => s + (b.amount || 0), 0);

    return {
      membersCash,
      membersScan,
      walkInCash,
      walkInScan,
      bevCash,
      bevScan,
      bevCashByCat,
      bevScanByCat,
      membersCashTotal: sumPayments(membersCash),
      membersScanTotal: sumPayments(membersScan),
      walkInCashTotal: sumWalkIns(walkInCash),
      walkInScanTotal: sumWalkIns(walkInScan),
      bevCashSelectedTotal: sumBev(bevCashByCat[bevCategory]),
      bevScanSelectedTotal: sumBev(bevScanByCat[bevCategory]),
    };
  }, [memberPayments, walkIns, beverageSales, bevCategory]);

  const activeTotalInfo = useMemo(() => {
    if (activeTab === 'members-cash') {
      return {
        label: 'Total Members Cash',
        amount: buckets.membersCashTotal,
        count: buckets.membersCash.length,
        tone: 'emerald',
      };
    }
    if (activeTab === 'members-scan') {
      return {
        label: 'Total Members Scan',
        amount: buckets.membersScanTotal,
        count: buckets.membersScan.length,
        tone: 'sky',
      };
    }
    if (activeTab === 'walkin-cash') {
      return {
        label: 'Total Walk-in Cash',
        amount: buckets.walkInCashTotal,
        count: buckets.walkInCash.length,
        tone: 'emerald',
      };
    }
    if (activeTab === 'walkin-scan') {
      return {
        label: 'Total Walk-in Scan',
        amount: buckets.walkInScanTotal,
        count: buckets.walkInScan.length,
        tone: 'sky',
      };
    }
    if (activeTab === 'beverage-cash') {
      return {
        label: `Total ${bevCategory} Cash`,
        amount: buckets.bevCashSelectedTotal,
        count: buckets.bevCashByCat[bevCategory].length,
        tone: 'emerald',
      };
    }
    return {
      label: `Total ${bevCategory} Scan`,
      amount: buckets.bevScanSelectedTotal,
      count: buckets.bevScanByCat[bevCategory].length,
      tone: 'sky',
    };
  }, [activeTab, buckets, bevCategory]);

  const handleAddMemberPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) {
      onNotify('error', 'Select Member', 'Please select a member first.');
      return;
    }
    const method = activeTab === 'members-scan' ? 'Scan' : 'Cash';
    const amt = Math.max(0, Math.round(Number(memberAmount) || 0));
    setSavingMemberPay(true);
    try {
      await createMemberPayment({
        memberId: selectedMemberId,
        amount: amt,
        paymentMethod: method,
        paymentDate: selectedDate,
        note: memberNote.trim(),
      });
      setMemberNote('');
      onNotify(
        'success',
        'Payment Added & Renewed',
        `${formatPKR(amt)} (${method}) recorded. Membership renewed for next month.`
      );
    } catch (err) {
      onNotify('error', 'Failed to Add Payment', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingMemberPay(false);
    }
  };

  const handleAddWalkInPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = walkInName.trim();
    const phone = walkInPhone.trim();
    if (!name || !phone) {
      onNotify('error', 'Missing Fields', 'Please enter customer name and phone number.');
      return;
    }
    const method = activeTab === 'walkin-scan' ? 'Scan' : 'Cash';
    const amt = Math.max(0, Math.round(Number(walkInAmount) || 0));
    setSavingWalkIn(true);
    try {
      await createWalkInCustomer({
        customerName: name,
        phone,
        paymentMethod: method,
        amount: amt,
        visitDate: selectedDate,
      });
      setWalkInName('');
      setWalkInPhone('');
      onNotify('success', 'Walk-in Payment Added', `${name} · ${formatPKR(amt)} (${method}).`);
    } catch (err) {
      onNotify('error', 'Failed to Add Walk-in', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingWalkIn(false);
    }
  };

  const handleAddBeverageSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = activeTab === 'beverage-scan' ? 'Scan' : 'Cash';
    const qty = Math.max(1, Math.round(Number(bevQty) || 1));
    const amt = Math.max(0, Math.round(Number(bevAmount) || 0));
    const label = bevItemName.trim() || bevCategory;
    setSavingBev(true);
    try {
      await createBeverageSale({
        category: bevCategory,
        itemName: label,
        quantity: qty,
        amount: amt,
        paymentMethod: method,
        saleDate: selectedDate,
      });
      setBevItemName('');
      setBevQty('1');
      onNotify(
        'success',
        `${bevCategory} Sale Added`,
        `${label} × ${qty} · ${formatPKR(amt)} (${method}).`
      );
    } catch (err) {
      onNotify('error', 'Failed to Add Sale', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingBev(false);
    }
  };

  const handleDeleteMemberPay = async (id: number) => {
    try {
      await deleteMemberPayment(id);
      onNotify('info', 'Payment Removed', 'Member payment record deleted.');
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteWalkInPay = async (id: number) => {
    try {
      await deleteWalkInCustomer(id);
      onNotify('info', 'Walk-in Removed', 'Walk-in payment record deleted.');
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteBevSale = async (id: number) => {
    try {
      await deleteBeverageSale(id);
      onNotify('info', 'Sale Removed', 'Water/Drinks/Protein sale deleted.');
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const tabs: {
    id: PaymentsTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count: number;
  }[] = [
    {
      id: 'members-cash',
      label: 'Members Paid Today Cash',
      icon: Banknote,
      count: buckets.membersCash.length,
    },
    {
      id: 'members-scan',
      label: 'Members Paid Today Scan',
      icon: QrCode,
      count: buckets.membersScan.length,
    },
    {
      id: 'walkin-cash',
      label: 'Cash for Walk-in',
      icon: UserCheck,
      count: buckets.walkInCash.length,
    },
    {
      id: 'walkin-scan',
      label: 'Scans for Walk-in',
      icon: QrCode,
      count: buckets.walkInScan.length,
    },
    {
      id: 'beverage-cash',
      label: 'Cash for Water & Drinks',
      icon: Droplets,
      count: buckets.bevCash.length,
    },
    {
      id: 'beverage-scan',
      label: 'Scan for Water & Drinks',
      icon: CupSoda,
      count: buckets.bevScan.length,
    },
  ];

  const isMemberTab = activeTab === 'members-cash' || activeTab === 'members-scan';
  const isWalkInTab = activeTab === 'walkin-cash' || activeTab === 'walkin-scan';
  const isBeverageTab = activeTab === 'beverage-cash' || activeTab === 'beverage-scan';

  const activeMemberList = activeTab === 'members-cash' ? buckets.membersCash : buckets.membersScan;
  const activeWalkInList = activeTab === 'walkin-cash' ? buckets.walkInCash : buckets.walkInScan;
  const activeBevList =
    activeTab === 'beverage-cash'
      ? buckets.bevCashByCat[bevCategory]
      : buckets.bevScanByCat[bevCategory];

  const bevCategoryCounts =
    activeTab === 'beverage-cash'
      ? {
          Water: buckets.bevCashByCat.Water.length,
          Drinks: buckets.bevCashByCat.Drinks.length,
          Proteins: buckets.bevCashByCat.Proteins.length,
        }
      : {
          Water: buckets.bevScanByCat.Water.length,
          Drinks: buckets.bevScanByCat.Drinks.length,
          Proteins: buckets.bevScanByCat.Proteins.length,
        };

  return (
    <div className="space-y-6">
      {/* Header with Top-Right Corner Total Cash */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Payments Ledger
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Track daily Cash &amp; Scan collections for Members, Walk-ins, and Water / Drinks / Proteins.
          </p>
        </div>

        {/* Top-Right Corner Date + Total Cash Pill */}
        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          <div className="flex items-center gap-2 bg-[#0F172A] border border-white/10 rounded-xl px-3.5 py-2.5">
            <CalendarDays className="w-4 h-4 text-cyan-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent text-xs font-mono text-white focus:outline-none"
              aria-label="Payment date"
            />
          </div>

          <div
            className={`rounded-2xl px-5 py-2.5 border flex items-center gap-3 shadow-lg ${
              activeTotalInfo.tone === 'sky'
                ? 'bg-[#161920] border-white/15'
                : 'bg-[#161920] border-white/15'
            }`}
          >
            <Wallet
              className={`w-5 h-5 ${
                activeTotalInfo.tone === 'sky' ? 'text-zinc-300' : 'text-emerald-400'
              }`}
            />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-slate-300 font-medium">
                {activeTotalInfo.label} ({activeTotalInfo.count})
              </p>
              <p
                className={`text-xl font-bold font-mono tabular-nums ${
                  activeTotalInfo.tone === 'sky' ? 'text-zinc-200' : 'text-emerald-300'
                }`}
              >
                {formatPKR(activeTotalInfo.amount)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 6 Tabs (A - F) */}
      <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-cyan-500 text-white shadow-md shadow-cyan-500/20'
                  : 'bg-[#0F172A] text-slate-300 hover:text-white border border-white/10'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/25">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Sub-options for Tabs E & F: Water | Drinks | Proteins */}
      {isBeverageTab && (
        <div className="flex flex-wrap items-center gap-2.5">
          {(
            [
              { id: 'Water', label: 'Water', icon: Droplets },
              { id: 'Drinks', label: 'Drinks', icon: CupSoda },
              { id: 'Proteins', label: 'Proteins', icon: Dumbbell },
            ] as const
          ).map((cat) => {
            const Icon = cat.icon;
            const active = bevCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => handleBevCategorySelect(cat.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                    : 'bg-[#0F172A] border-white/10 text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{cat.label}</span>
                <span className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-black/30">
                  {bevCategoryCounts[cat.id]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Add Form */}
      {isMemberTab && (
        <form onSubmit={handleAddMemberPayment} className="gym-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white font-display">
            Add Member {activeTab === 'members-scan' ? 'Scan' : 'Cash'} Payment (
            {formatDisplayDate(selectedDate)})
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-4">
              <label htmlFor="pay-member" className="block text-xs font-medium text-slate-300 mb-1.5">
                Select Member *
              </label>
              <select
                id="pay-member"
                value={selectedMemberId}
                onChange={(e) => handleMemberSelectChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-500"
              >
                {members.length === 0 ? (
                  <option value="">No members available</option>
                ) : (
                  members.map((m) => (
                    <option key={m.memberId} value={m.memberId}>
                      {m.memberId} — {m.fullName}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="md:col-span-3">
              <label htmlFor="pay-amount" className="block text-xs font-medium text-slate-300 mb-1.5">
                Amount (RPM) *
              </label>
              <input
                id="pay-amount"
                type="number"
                min={0}
                required
                value={memberAmount}
                onChange={(e) => setMemberAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="pay-note" className="block text-xs font-medium text-slate-300 mb-1.5">
                Note (Optional)
              </label>
              <input
                id="pay-note"
                type="text"
                value={memberNote}
                onChange={(e) => setMemberNote(e.target.value)}
                placeholder="e.g. Monthly fee"
                className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-white/10 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingMemberPay || members.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingMemberPay ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Add</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {isWalkInTab && (
        <form onSubmit={handleAddWalkInPayment} className="gym-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white font-display">
            Add Walk-in {activeTab === 'walkin-scan' ? 'Scan' : 'Cash'} Payment (
            {formatDisplayDate(selectedDate)})
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-4">
              <label htmlFor="wp-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                Customer Name *
              </label>
              <input
                id="wp-name"
                type="text"
                required
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="e.g. Hamza Tariq"
                className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-white/10 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="wp-phone" className="block text-xs font-medium text-slate-300 mb-1.5">
                Phone Number *
              </label>
              <input
                id="wp-phone"
                type="tel"
                required
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder="0300-1234567"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#090F1D] border border-white/10 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="wp-amount" className="block text-xs font-medium text-slate-300 mb-1.5">
                Amount (RPM) *
              </label>
              <input
                id="wp-amount"
                type="number"
                min={0}
                required
                value={walkInAmount}
                onChange={(e) => setWalkInAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingWalkIn}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingWalkIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Add</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {isBeverageTab && (
        <form onSubmit={handleAddBeverageSale} className="gym-card rounded-2xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white font-display">
            Add {bevCategory} {activeTab === 'beverage-scan' ? 'Scan' : 'Cash'} Sale (
            {formatDisplayDate(selectedDate)})
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-5">
              <label htmlFor="bev-item" className="block text-xs font-medium text-slate-300 mb-1.5">
                Item Name (Optional)
              </label>
              <input
                id="bev-item"
                type="text"
                value={bevItemName}
                onChange={(e) => setBevItemName(e.target.value)}
                placeholder={
                  bevCategory === 'Water'
                    ? 'e.g. Mineral Water 500ml'
                    : bevCategory === 'Drinks'
                      ? 'e.g. Sting / Gatorade'
                      : 'e.g. Whey Protein Scoop'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-white/10 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="bev-qty" className="block text-xs font-medium text-slate-300 mb-1.5">
                Qty *
              </label>
              <input
                id="bev-qty"
                type="number"
                min={1}
                required
                value={bevQty}
                onChange={(e) => setBevQty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="bev-amount" className="block text-xs font-medium text-slate-300 mb-1.5">
                Total Amount (RPM) *
              </label>
              <input
                id="bev-amount"
                type="number"
                min={0}
                required
                value={bevAmount}
                onChange={(e) => setBevAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-white/10 rounded-xl text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingBev}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-cyan-500 hover:bg-cyan-600 disabled:opacity-60 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingBev ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Add</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Records List */}
      <div className="gym-card rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-slate-400">
            <Loader2 className="w-5 h-5 text-cyan-400 animate-spin" />
            <span>Loading payments...</span>
          </div>
        ) : isMemberTab ? (
          activeMemberList.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Users className="w-9 h-9 text-gray-600 mx-auto" />
              <p className="text-sm font-medium text-white">
                No member {activeTab === 'members-scan' ? 'scan' : 'cash'} payments on{' '}
                {formatDisplayDate(selectedDate)}
              </p>
              <p className="text-xs text-slate-400">
                Use the form above or renew a member in Payment Date to record a payment.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {activeMemberList.map((p) => (
                <div
                  key={p.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
                        {p.memberId}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenMemberProfile(p.memberId)}
                        className="text-sm font-semibold text-white hover:text-cyan-400 transition-colors cursor-pointer"
                      >
                        {p.fullName}
                      </button>
                      <span className="text-xs font-mono text-slate-400">{p.phone}</span>
                    </div>
                    {p.note && <p className="text-xs text-slate-400">{p.note}</p>}
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-sm font-mono font-bold tabular-nums ${
                        p.paymentMethod === 'Scan' ? 'text-zinc-300' : 'text-emerald-400'
                      }`}
                    >
                      {formatPKR(p.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteMemberPay(p.id)}
                      className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                      aria-label="Delete payment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : isWalkInTab ? (
          activeWalkInList.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <UserCheck className="w-9 h-9 text-gray-600 mx-auto" />
              <p className="text-sm font-medium text-white">
                No walk-in {activeTab === 'walkin-scan' ? 'scan' : 'cash'} payments on{' '}
                {formatDisplayDate(selectedDate)}
              </p>
              <p className="text-xs text-slate-400">
                Add a walk-in payment above or from Attendance → Walk-in Customers Today.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {activeWalkInList.map((w) => (
                <div
                  key={w.id}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                >
                  <div className="flex flex-wrap items-center gap-3 min-w-0">
                    <span className="text-sm font-semibold text-white">{w.customerName}</span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-mono text-slate-400">
                      <Phone className="w-3 h-3" />
                      {w.phone}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-sm font-mono font-bold tabular-nums ${
                        w.paymentMethod === 'Scan' ? 'text-zinc-300' : 'text-emerald-400'
                      }`}
                    >
                      {formatPKR(w.amount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteWalkInPay(w.id)}
                      className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                      aria-label="Delete walk-in payment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : activeBevList.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Droplets className="w-9 h-9 text-gray-600 mx-auto" />
            <p className="text-sm font-medium text-white">
              No {bevCategory} {activeTab === 'beverage-scan' ? 'scan' : 'cash'} sales on{' '}
              {formatDisplayDate(selectedDate)}
            </p>
            <p className="text-xs text-slate-400">
              Add a {bevCategory.toLowerCase()} sale above or sync from the second interface.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {activeBevList.map((b) => (
              <div
                key={b.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
              >
                <div className="flex flex-wrap items-center gap-3 min-w-0">
                  <span className="text-xs font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
                    {b.category}
                  </span>
                  <span className="text-sm font-semibold text-white">{b.itemName}</span>
                  <span className="text-xs font-mono text-slate-400">Qty: {b.quantity}</span>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span
                    className={`text-sm font-mono font-bold tabular-nums ${
                      b.paymentMethod === 'Scan' ? 'text-zinc-300' : 'text-emerald-400'
                    }`}
                  >
                    {formatPKR(b.amount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteBevSale(b.id)}
                    className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                    aria-label="Delete sale"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
