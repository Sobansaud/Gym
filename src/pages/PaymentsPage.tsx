import { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  CupSoda,
  Droplets,
  Dumbbell,
  Loader2,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Save,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatDisplayDate, formatPKR, getTodayStr } from '../lib/dateUtils';
import {
  createBeverageSale,
  createMemberPayment,
  createWalkInCustomer,
  deleteBeverageSale,
  deleteMemberPayment,
  deletePendingPayment,
  deleteWalkInCustomer,
  payPendingPayment,
  subscribeBeverageSales,
  subscribeMemberPayments,
  subscribePendingPayments,
  subscribeWalkIns,
  updateBeverageSale,
  updateMemberPayment,
  updateWalkInCustomer,
} from '../services/gymService';
import {
  BeverageCategory,
  BeverageSale,
  Member,
  MemberPayment,
  PaymentsTab,
  PendingPayment,
  UserRole,
  WalkInCustomer,
} from '../types/gym';

interface PaymentsPageProps {
  role: UserRole;
  activeTab: PaymentsTab;
  onTabChange: (tab: PaymentsTab) => void;
  members: Member[];
  onOpenMemberProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const WALKIN_FEE = 7;
const WATER_PRICE = 2;
const DRINK_PRICES = [5, 7] as const;

function isOlderThan24Hours(isoDate: string): boolean {
  const createdMs = new Date(isoDate).getTime();
  if (!Number.isFinite(createdMs)) return false;
  return Date.now() - createdMs > 24 * 60 * 60 * 1000;
}

export function PaymentsPage({
  role,
  activeTab,
  onTabChange,
  members,
  onOpenMemberProfile,
  onNotify,
}: PaymentsPageProps) {
  const todayStr = getTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const effectiveDate = role === 'staff' ? todayStr : selectedDate;

  const [memberPayments, setMemberPayments] = useState<MemberPayment[]>([]);
  const [walkIns, setWalkIns] = useState<WalkInCustomer[]>([]);
  const [beverageSales, setBeverageSales] = useState<BeverageSale[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPayment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Pay Pending modal state
  const [payTarget, setPayTarget] = useState<PendingPayment | null>(null);
  const [customPayAmount, setCustomPayAmount] = useState<string>('');
  const [payingPending, setPayingPending] = useState<boolean>(false);

  // Beverage sub-option: Water | Drinks | Proteins
  const [bevCategory, setBevCategory] = useState<BeverageCategory>('Water');
  const [editingBev, setEditingBev] = useState<BeverageSale | null>(null);
  const [bevItemName, setBevItemName] = useState<string>('');
  const [bevQty, setBevQty] = useState<string>('1');
  const [drinkUnitPrice, setDrinkUnitPrice] = useState<number>(5);
  const [proteinAmount, setProteinAmount] = useState<string>('10');
  const [savingBev, setSavingBev] = useState<boolean>(false);

  // Add / Edit Member Payment form state
  const [editingMemberPay, setEditingMemberPay] = useState<MemberPayment | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [memberAmount, setMemberAmount] = useState<string>('4500');
  const [memberNote, setMemberNote] = useState<string>('');
  const [savingMemberPay, setSavingMemberPay] = useState<boolean>(false);

  // Add / Edit Walk-in Payment form state (7 RM)
  const [editingWalkIn, setEditingWalkIn] = useState<WalkInCustomer | null>(null);
  const [walkInName, setWalkInName] = useState<string>('');
  const [walkInPhone, setWalkInPhone] = useState<string>('');
  const [savingWalkIn, setSavingWalkIn] = useState<boolean>(false);

  useEffect(() => {
    setLoading(true);
    let doneCount = 0;
    const markReady = () => {
      doneCount++;
      if (doneCount >= 3) setLoading(false);
    };

    const unsubPayments = subscribeMemberPayments(
      effectiveDate,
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
      effectiveDate,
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
      effectiveDate,
      (items) => {
        setBeverageSales(items);
        markReady();
      },
      (err) => {
        markReady();
        onNotify('error', 'Failed to load water/drinks sales', err.message);
      }
    );

    const unsubPending = subscribePendingPayments(
      (items) => {
        setPendingPayments(items);
      },
      (err) => {
        onNotify('error', 'Failed to load pending payments', err.message);
      }
    );

    return () => {
      unsubPayments();
      unsubWalkIns();
      unsubBev();
      unsubPending();
    };
  }, [effectiveDate, onNotify]);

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

  const computedBeverageTotal = useMemo(() => {
    const qty = Math.max(1, Math.round(Number(bevQty) || 1));
    if (bevCategory === 'Water') return qty * WATER_PRICE;
    if (bevCategory === 'Drinks') return qty * drinkUnitPrice;
    return Math.max(0, Math.round(Number(proteinAmount) || 0));
  }, [bevCategory, bevQty, drinkUnitPrice, proteinAmount]);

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
    const sumPending = pendingPayments.reduce((s, p) => s + (p.pendingAmount || 0), 0);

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
      pendingTotal: sumPending,
    };
  }, [memberPayments, walkIns, beverageSales, pendingPayments, bevCategory]);

  const activeTotalInfo = useMemo(() => {
    if (activeTab === 'members-cash') {
      return {
        label: 'Total Members Cash',
        amount: buckets.membersCashTotal,
        count: buckets.membersCash.length,
      };
    }
    if (activeTab === 'members-scan') {
      return {
        label: 'Total Members Scan',
        amount: buckets.membersScanTotal,
        count: buckets.membersScan.length,
      };
    }
    if (activeTab === 'walkin-cash') {
      return {
        label: 'Total Walk-in Cash',
        amount: buckets.walkInCashTotal,
        count: buckets.walkInCash.length,
      };
    }
    if (activeTab === 'walkin-scan') {
      return {
        label: 'Total Walk-in Scan',
        amount: buckets.walkInScanTotal,
        count: buckets.walkInScan.length,
      };
    }
    if (activeTab === 'beverage-cash') {
      return {
        label: `Total ${bevCategory} Cash`,
        amount: buckets.bevCashSelectedTotal,
        count: buckets.bevCashByCat[bevCategory].length,
      };
    }
    if (activeTab === 'beverage-scan') {
      return {
        label: `Total ${bevCategory} Scan`,
        amount: buckets.bevScanSelectedTotal,
        count: buckets.bevScanByCat[bevCategory].length,
      };
    }
    return {
      label: 'Total Pending Payment',
      amount: buckets.pendingTotal,
      count: pendingPayments.length,
    };
  }, [activeTab, buckets, bevCategory, pendingPayments.length]);

  const handleSaveMemberPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) {
      onNotify('error', 'Select Member', 'Please select a member first.');
      return;
    }
    const method = activeTab === 'members-scan' ? 'Scan' : 'Cash';
    const amt = Math.max(0, Math.round(Number(memberAmount) || 0));
    setSavingMemberPay(true);
    try {
      if (editingMemberPay) {
        await updateMemberPayment(editingMemberPay.id, {
          memberId: selectedMemberId,
          amount: amt,
          paymentMethod: method,
          paymentDate: editingMemberPay.paymentDate,
          note: memberNote.trim(),
        });
        setEditingMemberPay(null);
        setMemberNote('');
        onNotify('success', 'Payment Updated', `${formatPKR(amt)} (${method}) updated.`);
      } else {
        await createMemberPayment({
          memberId: selectedMemberId,
          amount: amt,
          paymentMethod: method,
          paymentDate: effectiveDate,
          note: memberNote.trim(),
        });
        setMemberNote('');
        onNotify(
          'success',
          'Payment Added & Renewed',
          `${formatPKR(amt)} (${method}) recorded. Membership renewed for next month.`
        );
      }
    } catch (err) {
      onNotify('error', 'Failed to Save Payment', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingMemberPay(false);
    }
  };

  const handleSaveWalkInPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = walkInName.trim();
    const phone = walkInPhone.trim();
    if (!name || !phone) {
      onNotify('error', 'Missing Fields', 'Please enter customer name and phone number.');
      return;
    }
    const method = activeTab === 'walkin-scan' ? 'Scan' : 'Cash';
    setSavingWalkIn(true);
    try {
      if (editingWalkIn) {
        await updateWalkInCustomer(editingWalkIn.id, {
          customerName: name,
          phone,
          paymentMethod: method,
          amount: WALKIN_FEE,
          visitDate: editingWalkIn.visitDate,
        });
        setEditingWalkIn(null);
        setWalkInName('');
        setWalkInPhone('');
        onNotify('success', 'Walk-in Updated', `${name} · ${formatPKR(WALKIN_FEE)} (${method}).`);
      } else {
        await createWalkInCustomer({
          customerName: name,
          phone,
          paymentMethod: method,
          amount: WALKIN_FEE,
          visitDate: effectiveDate,
        });
        setWalkInName('');
        setWalkInPhone('');
        onNotify(
          'success',
          'Walk-in Payment Added',
          `${name} · ${formatPKR(WALKIN_FEE)} (${method}).`
        );
      }
    } catch (err) {
      onNotify('error', 'Failed to Save Walk-in', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingWalkIn(false);
    }
  };

  const handleSaveBeverageSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = activeTab === 'beverage-scan' ? 'Scan' : 'Cash';
    const qty = Math.max(1, Math.round(Number(bevQty) || 1));
    const amt = computedBeverageTotal;
    const label = bevItemName.trim() || bevCategory;
    setSavingBev(true);
    try {
      if (editingBev) {
        await updateBeverageSale(editingBev.id, {
          category: bevCategory,
          itemName: label,
          quantity: qty,
          amount: amt,
          paymentMethod: method,
          saleDate: editingBev.saleDate,
        });
        setEditingBev(null);
        setBevItemName('');
        setBevQty('1');
        onNotify(
          'success',
          `${bevCategory} Sale Updated`,
          `${label} × ${qty} · ${formatPKR(amt)} (${method}).`
        );
      } else {
        await createBeverageSale({
          category: bevCategory,
          itemName: label,
          quantity: qty,
          amount: amt,
          paymentMethod: method,
          saleDate: effectiveDate,
        });
        setBevItemName('');
        setBevQty('1');
        onNotify(
          'success',
          `${bevCategory} Sale Added`,
          `${label} × ${qty} · ${formatPKR(amt)} (${method}).`
        );
      }
    } catch (err) {
      onNotify('error', 'Failed to Save Sale', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingBev(false);
    }
  };

  const handleDeleteMemberPay = async (id: number) => {
    try {
      await deleteMemberPayment(id);
      if (editingMemberPay?.id === id) setEditingMemberPay(null);
      onNotify('info', 'Payment Removed', 'Member payment record deleted.');
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteWalkInPay = async (id: number) => {
    try {
      await deleteWalkInCustomer(id);
      if (editingWalkIn?.id === id) setEditingWalkIn(null);
      onNotify('info', 'Walk-in Removed', 'Walk-in payment record deleted.');
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteBevSale = async (id: number) => {
    try {
      await deleteBeverageSale(id);
      if (editingBev?.id === id) setEditingBev(null);
      onNotify('info', 'Sale Removed', 'Water/Drinks/Protein sale deleted.');
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handlePayPending = async (mode: 'full' | 'custom') => {
    if (!payTarget) return;
    const customAmt = Math.max(0, Math.round(Number(customPayAmount) || 0));
    if (mode === 'custom' && customAmt <= 0) {
      onNotify('error', 'Invalid Amount', 'Please enter a valid custom amount.');
      return;
    }

    setPayingPending(true);
    try {
      const res = await payPendingPayment(payTarget.id, {
        mode,
        customAmount: mode === 'custom' ? customAmt : undefined,
        paymentDate: effectiveDate,
        paymentMethod: payTarget.paymentMethod,
      });
      if (res.cleared) {
        onNotify(
          'success',
          'Pending Payment Cleared',
          `${payTarget.fullName} paid ${formatPKR(res.paidAmount)} (${formatDisplayDate(effectiveDate)}).`
        );
      } else {
        onNotify(
          'success',
          'Partial Pending Paid',
          `${payTarget.fullName} paid ${formatPKR(res.paidAmount)}. Remaining pending: ${formatPKR(res.remainingAmount)}.`
        );
      }
      setPayTarget(null);
      setCustomPayAmount('');
    } catch (err) {
      onNotify('error', 'Payment Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setPayingPending(false);
    }
  };

  const handleDeletePending = async (id: number) => {
    try {
      await deletePendingPayment(id);
      onNotify('info', 'Pending Removed', 'Pending payment entry deleted.');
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
    {
      id: 'pending-payments',
      label: 'Pending Payment',
      icon: Clock,
      count: pendingPayments.length,
    },
  ];

  const isMemberTab = activeTab === 'members-cash' || activeTab === 'members-scan';
  const isWalkInTab = activeTab === 'walkin-cash' || activeTab === 'walkin-scan';
  const isBeverageTab = activeTab === 'beverage-cash' || activeTab === 'beverage-scan';
  const isPendingTab = activeTab === 'pending-payments';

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
          <p className="text-sm text-zinc-400 mt-0.5">
            Track daily Cash &amp; Scan collections for Members, Walk-ins (7 RM), Water (2 RM), Drinks (5/7 RM), and Proteins.
          </p>
        </div>

        {/* Top-Right Corner Date (Admin only) + Total Cash Pill */}
        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          {role === 'admin' && (
            <div className="flex items-center gap-2 bg-[#0B1224] border border-blue-400/15 rounded-xl px-3.5 py-2.5">
              <CalendarDays className="w-4 h-4 text-zinc-300" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-mono text-white focus:outline-none"
                aria-label="Payment date"
              />
            </div>
          )}

          <div className="rounded-xl px-5 py-2.5 border bg-[#0B1224] border-white/15 flex items-center gap-3">
            <Wallet className="w-5 h-5 text-zinc-300" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-zinc-300 font-medium">
                {activeTotalInfo.label} ({activeTotalInfo.count})
              </p>
              <p className="text-xl font-bold font-mono tabular-nums text-white">
                {formatPKR(activeTotalInfo.amount)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 6 Tabs (A - F) */}
      <div className="flex flex-wrap gap-2 border-b border-blue-400/15 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setEditingMemberPay(null);
                setEditingWalkIn(null);
                setEditingBev(null);
                onTabChange(tab.id);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
                  : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              <span className="px-1.5 py-0.5 text-xs font-mono rounded bg-black/15">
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
              { id: 'Water', label: 'Water (2 RM)', icon: Droplets },
              { id: 'Drinks', label: 'Drinks (5 / 7 RM)', icon: CupSoda },
              { id: 'Proteins', label: 'Proteins', icon: Dumbbell },
            ] as const
          ).map((cat) => {
            const Icon = cat.icon;
            const active = bevCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setEditingBev(null);
                  setBevCategory(cat.id);
                }}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 border-blue-400/50 text-white shadow-sm shadow-blue-600/25'
                    : 'bg-[#0B1224] border-blue-400/15 text-zinc-400 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{cat.label}</span>
                <span className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-black/15">
                  {bevCategoryCounts[cat.id]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Add / Edit Form */}
      {isMemberTab && (
        <form onSubmit={handleSaveMemberPayment} className="gym-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white font-display">
              {editingMemberPay
                ? `Edit Member Payment · ${editingMemberPay.fullName}`
                : `Add Member ${activeTab === 'members-scan' ? 'Scan' : 'Cash'} Payment (${formatDisplayDate(effectiveDate)})`}
            </h3>
            {editingMemberPay && (
              <button
                type="button"
                onClick={() => {
                  setEditingMemberPay(null);
                  setMemberNote('');
                }}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-4">
              <label htmlFor="pay-member" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Select Member *
              </label>
              <select
                id="pay-member"
                value={selectedMemberId}
                onChange={(e) => handleMemberSelectChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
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
              <label htmlFor="pay-amount" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Amount (RM) *
              </label>
              <input
                id="pay-amount"
                type="number"
                min={0}
                required
                value={memberAmount}
                onChange={(e) => setMemberAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="pay-note" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Note (Optional)
              </label>
              <input
                id="pay-note"
                type="text"
                value={memberNote}
                onChange={(e) => setMemberNote(e.target.value)}
                placeholder="e.g. Monthly fee"
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingMemberPay || members.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-60 text-white shadow-md shadow-blue-600/20 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingMemberPay ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : editingMemberPay ? (
                  <Save className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>{editingMemberPay ? 'Update' : 'Add'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {isWalkInTab && (
        <form onSubmit={handleSaveWalkInPayment} className="gym-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white font-display">
              {editingWalkIn
                ? `Edit Walk-in · ${editingWalkIn.customerName}`
                : `Add Walk-in ${activeTab === 'walkin-scan' ? 'Scan' : 'Cash'} Payment (${formatDisplayDate(effectiveDate)})`}
            </h3>
            {editingWalkIn && (
              <button
                type="button"
                onClick={() => {
                  setEditingWalkIn(null);
                  setWalkInName('');
                  setWalkInPhone('');
                }}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-4">
              <label htmlFor="wp-name" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Customer Name *
              </label>
              <input
                id="wp-name"
                type="text"
                required
                value={walkInName}
                onChange={(e) => setWalkInName(e.target.value)}
                placeholder="e.g. Hamza Tariq"
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="wp-phone" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Phone Number *
              </label>
              <input
                id="wp-phone"
                type="tel"
                required
                value={walkInPhone}
                onChange={(e) => setWalkInPhone(e.target.value)}
                placeholder="0300-1234567"
                className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                Walk-in Fee
              </label>
              <div className="w-full px-3.5 py-2.5 text-sm font-mono font-bold bg-[#060B18] border border-blue-400/15 rounded-xl text-emerald-400">
                {formatPKR(WALKIN_FEE)}
              </div>
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingWalkIn}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-60 text-white shadow-md shadow-blue-600/20 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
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
      )}

      {isBeverageTab && (
        <form onSubmit={handleSaveBeverageSale} className="gym-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white font-display">
              {editingBev
                ? `Edit ${bevCategory} Sale · ${editingBev.itemName}`
                : `Add ${bevCategory} ${activeTab === 'beverage-scan' ? 'Scan' : 'Cash'} Sale (${formatDisplayDate(effectiveDate)})`}
            </h3>
            {editingBev && (
              <button
                type="button"
                onClick={() => {
                  setEditingBev(null);
                  setBevItemName('');
                  setBevQty('1');
                }}
                className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Cancel</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
            <div className="md:col-span-4">
              <label htmlFor="bev-item" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Item Name (Optional)
              </label>
              <input
                id="bev-item"
                type="text"
                value={bevItemName}
                onChange={(e) => setBevItemName(e.target.value)}
                placeholder={
                  bevCategory === 'Water'
                    ? 'e.g. Mineral Water'
                    : bevCategory === 'Drinks'
                      ? 'e.g. Energy Drink'
                      : 'e.g. Whey Protein Scoop'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="bev-qty" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Qty *
              </label>
              <input
                id="bev-qty"
                type="number"
                min={1}
                required
                value={bevQty}
                onChange={(e) => setBevQty(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
              />
            </div>

            <div className="md:col-span-4">
              {bevCategory === 'Water' && (
                <>
                  <label className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Water Price
                  </label>
                  <div className="w-full px-3.5 py-2.5 text-sm font-mono font-bold bg-[#060B18] border border-blue-400/15 rounded-xl text-emerald-400">
                    {formatPKR(WATER_PRICE)} · Total: {formatPKR(computedBeverageTotal)}
                  </div>
                </>
              )}

              {bevCategory === 'Drinks' && (
                <>
                  <label htmlFor="drink-price" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Select Drink Price *
                  </label>
                  <select
                    id="drink-price"
                    value={drinkUnitPrice}
                    onChange={(e) => setDrinkUnitPrice(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
                  >
                    {DRINK_PRICES.map((p) => (
                      <option key={p} value={p}>
                        {formatPKR(p)} (Total: {formatPKR(p * Math.max(1, Math.round(Number(bevQty) || 1)))})
                      </option>
                    ))}
                  </select>
                </>
              )}

              {bevCategory === 'Proteins' && (
                <>
                  <label htmlFor="bev-amount" className="block text-xs font-medium text-zinc-300 mb-1.5">
                    Total Amount (RM) *
                  </label>
                  <input
                    id="bev-amount"
                    type="number"
                    min={0}
                    required
                    value={proteinAmount}
                    onChange={(e) => setProteinAmount(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
                  />
                </>
              )}
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingBev}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-60 text-white shadow-md shadow-blue-600/20 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingBev ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : editingBev ? (
                  <Save className="w-4 h-4" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>{editingBev ? 'Update' : 'Add'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Records List */}
      <div className="gym-card rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-zinc-400">
            <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
            <span>Loading payments...</span>
          </div>
        ) : isMemberTab ? (
          activeMemberList.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Users className="w-9 h-9 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-white">
                No member {activeTab === 'members-scan' ? 'scan' : 'cash'} payments on{' '}
                {formatDisplayDate(effectiveDate)}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {activeMemberList.map((p) => {
                const editLocked = role === 'staff' && isOlderThan24Hours(p.createdAt);
                return (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded">
                          {p.memberId}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenMemberProfile(p.memberId)}
                          className="text-sm font-semibold text-white hover:underline cursor-pointer"
                        >
                          {p.fullName}
                        </button>
                        <span className="text-xs font-mono text-zinc-400">{p.phone}</span>
                      </div>
                      {p.note && <p className="text-xs text-zinc-400">{p.note}</p>}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                        {formatPKR(p.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={editLocked}
                        onClick={() => {
                          setEditingMemberPay(p);
                          setSelectedMemberId(p.memberId);
                          setMemberAmount(String(p.amount));
                          setMemberNote(p.note || '');
                        }}
                        title={editLocked ? 'Edit locked after 24 hours' : 'Edit'}
                        className="p-1.5 text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                        aria-label="Edit payment"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMemberPay(p.id)}
                          className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                          aria-label="Delete payment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : isWalkInTab ? (
          activeWalkInList.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <UserCheck className="w-9 h-9 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-white">
                No walk-in {activeTab === 'walkin-scan' ? 'scan' : 'cash'} payments on{' '}
                {formatDisplayDate(effectiveDate)}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {activeWalkInList.map((w) => {
                const editLocked = role === 'staff' && isOlderThan24Hours(w.createdAt);
                return (
                  <div
                    key={w.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                  >
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                      <span className="text-sm font-semibold text-white">{w.customerName}</span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400">
                        <Phone className="w-3 h-3" />
                        {w.phone}
                      </span>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                        {formatPKR(w.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={editLocked}
                        onClick={() => {
                          setEditingWalkIn(w);
                          setWalkInName(w.customerName);
                          setWalkInPhone(w.phone);
                        }}
                        title={editLocked ? 'Edit locked after 24 hours' : 'Edit'}
                        className="p-1.5 text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                        aria-label="Edit walk-in"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteWalkInPay(w.id)}
                          className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                          aria-label="Delete walk-in payment"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : isBeverageTab ? (
          activeBevList.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Droplets className="w-9 h-9 text-zinc-600 mx-auto" />
              <p className="text-sm font-medium text-white">
                No {bevCategory} {activeTab === 'beverage-scan' ? 'scan' : 'cash'} sales on{' '}
                {formatDisplayDate(effectiveDate)}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/8">
              {activeBevList.map((b) => {
                const editLocked = role === 'staff' && isOlderThan24Hours(b.createdAt);
                return (
                  <div
                    key={b.id}
                    className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
                  >
                    <div className="flex flex-wrap items-center gap-3 min-w-0">
                      <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded">
                        {b.category}
                      </span>
                      <span className="text-sm font-semibold text-white">{b.itemName}</span>
                      <span className="text-xs font-mono text-zinc-400">Qty: {b.quantity}</span>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                        {formatPKR(b.amount)}
                      </span>
                      <button
                        type="button"
                        disabled={editLocked}
                        onClick={() => {
                          setEditingBev(b);
                          setBevCategory(b.category);
                          setBevItemName(b.itemName);
                          setBevQty(String(b.quantity));
                          if (b.category === 'Drinks') {
                            const unit = Math.round(b.amount / Math.max(1, b.quantity));
                            setDrinkUnitPrice(unit === 7 ? 7 : 5);
                          } else if (b.category === 'Proteins') {
                            setProteinAmount(String(b.amount));
                          }
                        }}
                        title={editLocked ? 'Edit locked after 24 hours' : 'Edit'}
                        className="p-1.5 text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                        aria-label="Edit sale"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {role === 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteBevSale(b.id)}
                          className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                          aria-label="Delete sale"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : isPendingTab && pendingPayments.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
            <p className="text-sm font-medium text-white">No pending payments</p>
            <p className="text-xs text-zinc-400">
              When adding a member payment with a note (e.g. 100 RM pending), it will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {pendingPayments.map((pp) => (
              <div
                key={pp.id}
                className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02]"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded">
                      {pp.memberId}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenMemberProfile(pp.memberId)}
                      className="text-sm font-bold text-white hover:underline cursor-pointer"
                    >
                      {pp.fullName}
                    </button>
                    <span className="text-xs font-mono text-zinc-400">{pp.phone}</span>
                  </div>
                  <p className="text-xs text-amber-300">Note: {pp.note || 'Pending balance'}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <span className="text-sm font-mono font-bold tabular-nums text-amber-300 mr-1">
                    {formatPKR(pp.pendingAmount)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPayTarget(pp);
                      setCustomPayAmount(String(pp.pendingAmount));
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white rounded-lg shadow-md shadow-blue-600/20 transition-all cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Pay</span>
                  </button>
                  {role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => handleDeletePending(pp.id)}
                      className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                      aria-label="Delete pending payment"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Pending Payment Modal: Paid Full or Custom Amount */}
      {payTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md gym-card rounded-2xl p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white font-display">
                  Pay Pending Balance
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {payTarget.fullName} ({payTarget.memberId}) · Pending:{' '}
                  <span className="text-amber-300 font-mono font-bold">
                    {formatPKR(payTarget.pendingAmount)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPayTarget(null)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Option 1: Paid Full */}
              <button
                type="button"
                disabled={payingPending}
                onClick={() => handlePayPending('full')}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 text-sm font-bold rounded-xl transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Paid Full ({formatPKR(payTarget.pendingAmount)})</span>
              </button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-white/10" />
                <span className="px-3 text-[11px] uppercase tracking-wider text-zinc-400">
                  Or Custom Amount
                </span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              {/* Option 2: Custom Amount */}
              <div className="flex items-center gap-2.5">
                <input
                  type="number"
                  min={1}
                  max={payTarget.pendingAmount > 0 ? payTarget.pendingAmount : undefined}
                  value={customPayAmount}
                  onChange={(e) => setCustomPayAmount(e.target.value)}
                  placeholder="Enter RM amount"
                  className="flex-1 px-3.5 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/20 rounded-xl text-white focus:outline-none focus:border-blue-400"
                />
                <button
                  type="button"
                  disabled={payingPending}
                  onClick={() => handlePayPending('custom')}
                  className="px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 disabled:opacity-50 text-white text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                >
                  Pay Custom
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
