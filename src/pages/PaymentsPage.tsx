import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  CalendarDays,
  CheckCircle2,
  Clock,
  CupSoda,
  Droplets,
  Eye,
  Gift,
  ImagePlus,
  Loader2,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Receipt,
  Save,
  Search,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { addDaysToDateStr, formatDisplayDate, formatMalaysiaDateTime, formatPKR, getTodayStr } from '../lib/dateUtils';
import { compressIdCardImage } from '../lib/imageUtils';
import {
  createBeverageSale,
  createExpense,
  createMemberPayment,
  createStaffPayment,
  createWalkInCustomer,
  createWalkInPromotion,
  deleteBeverageSale,
  deleteExpense,
  deleteMemberPayment,
  deletePendingPayment,
  deleteStaffPayment,
  deleteWalkInCustomer,
  deleteWalkInPromotion,
  fetchGrandTotal,
  fetchStaffPaymentsByDate,
  fetchStock,
  fetchWalkInHistory,
  fetchWalkInPromotions,
  payPendingPayment,
  subscribeBeverageSales,
  subscribeMemberPayments,
  subscribePendingPayments,
  subscribeWalkIns,
  updateBeverageSale,
  updateExpense,
  updateMemberPayment,
  updatePendingPayment,
  updateStaffPayment,
  updateWalkInCustomer,
} from '../services/gymService';
import {
  BeverageCategory,
  BeverageSale,
  ExpenseRecord,
  Member,
  MemberPayment,
  PaymentsTab,
  PendingPayment,
  PromotionType,
  StaffPayment,
  StockItem,
  UserRole,
  WalkInCustomer,
  WalkInPromotion,
} from '../types/gym';

interface PaymentsPageProps {
  role: UserRole;
  activeTab: PaymentsTab;
  onTabChange: (tab: PaymentsTab) => void;
  members: Member[];
  initialMemberId?: string | null;
  onClearInitialMemberId?: () => void;
  onOpenMemberProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

const WALKIN_FEE = 7;
const WATER_PRICE = 2;
const DRINK_5_OPTIONS = ['Yellow Red', 'Yellow Orange', 'Black Yellow', 'Black Red'] as const;
const PROTEIN_PRESETS: { name: string; price: number }[] = [
  { name: 'Whey Depot', price: 5 },
  { name: 'Coffee Blend', price: 30 },
  { name: 'Creatine', price: 190 },
  { name: 'ISO Ject', price: 550 },
  { name: 'Carnigen', price: 200 },
  { name: 'EVP', price: 230 },
  { name: 'Shakers', price: 25 },
];
const PROMO_TYPES: PromotionType[] = ['Review', 'TikTok', 'Instagram', 'Free'];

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
  initialMemberId,
  onClearInitialMemberId,
  onOpenMemberProfile,
  onNotify,
}: PaymentsPageProps) {
  const todayStr = getTodayStr();
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const effectiveDate = role === 'staff' ? todayStr : selectedDate;

  const [memberPayments, setMemberPayments] = useState<MemberPayment[]>([]);
  const [walkIns, setWalkIns] = useState<WalkInCustomer[]>([]);
  const [walkInHistory, setWalkInHistory] = useState<WalkInCustomer[]>([]);
  const [promotions, setPromotions] = useState<WalkInPromotion[]>([]);
  const [beverageSales, setBeverageSales] = useState<BeverageSale[]>([]);
  const [pendingPayments, setPendingPayments] = useState<PendingPayment[]>([]);
  const [staffPayments, setStaffPayments] = useState<StaffPayment[]>([]);
  const [yesterdayStaff, setYesterdayStaff] = useState<StaffPayment[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [stockItems, setStockItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [noteDetailModal, setNoteDetailModal] = useState<{
    title: string;
    subtitle: string;
    paidAmount: number;
    pendingAmount: number;
    note: string;
  } | null>(null);

  // Pay Pending modal state
  const [payTarget, setPayTarget] = useState<PendingPayment | null>(null);
  const [customPayAmount, setCustomPayAmount] = useState<string>('');
  const [pendingPayMethod, setPendingPayMethod] = useState<'Cash' | 'Scan'>('Cash');
  const [payingPending, setPayingPending] = useState<boolean>(false);

  // Edit Pending modal state (Admin only)
  const [editPendingTarget, setEditPendingTarget] = useState<PendingPayment | null>(null);
  const [editPendingAmount, setEditPendingAmount] = useState<string>('');
  const [editPendingNote, setEditPendingNote] = useState<string>('');
  const [editPendingMethod, setEditPendingMethod] = useState<'Cash' | 'Scan'>('Cash');
  const [savingEditPending, setSavingEditPending] = useState<boolean>(false);

  // Beverage sub-option: Water | Drinks | Proteins | Other (custom items)
  const [bevCategory, setBevCategory] = useState<BeverageCategory>('Water');
  const [editingBev, setEditingBev] = useState<BeverageSale | null>(null);
  const [bevItemName, setBevItemName] = useState<string>('Water');
  const [bevQty, setBevQty] = useState<string>('1');
  const [drinkUnitPrice, setDrinkUnitPrice] = useState<number>(7);
  const [drink5Choice, setDrink5Choice] = useState<string>(DRINK_5_OPTIONS[0]);
  const [proteinChoice, setProteinChoice] = useState<string>(PROTEIN_PRESETS[0].name);
  const [proteinMemberId, setProteinMemberId] = useState<string>('');
  const [proteinNote, setProteinNote] = useState<string>('');
  const [customItemPrice, setCustomItemPrice] = useState<string>('0');
  const [bevReceipt, setBevReceipt] = useState<string>('');
  const [savingBev, setSavingBev] = useState<boolean>(false);

  // Add / Edit Member Payment form state (Default 110 RM editable)
  const [editingMemberPay, setEditingMemberPay] = useState<MemberPayment | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [memberSearchText, setMemberSearchText] = useState<string>('');
  const [memberDropdownOpen, setMemberDropdownOpen] = useState<boolean>(false);
  const [memberAmount, setMemberAmount] = useState<string>('110');
  const [memberMonths, setMemberMonths] = useState<number>(1);
  const [memberNote, setMemberNote] = useState<string>('');
  const [memberReceipt, setMemberReceipt] = useState<string>('');
  const [savingMemberPay, setSavingMemberPay] = useState<boolean>(false);

  // Add / Edit Walk-in Payment form state (7 RM + Returning search)
  const [editingWalkIn, setEditingWalkIn] = useState<WalkInCustomer | null>(null);
  const [walkInName, setWalkInName] = useState<string>('');
  const [walkInPhone, setWalkInPhone] = useState<string>('');
  const [walkInSearchQuery, setWalkInSearchQuery] = useState<string>('');
  const [walkInReceipt, setWalkInReceipt] = useState<string>('');
  const [savingWalkIn, setSavingWalkIn] = useState<boolean>(false);

  // Walk-in Promotion form state
  const [promoName, setPromoName] = useState<string>('');
  const [promoPhone, setPromoPhone] = useState<string>('');
  const [promoType, setPromoType] = useState<PromotionType>('Review');
  const [promoReceipt, setPromoReceipt] = useState<string>('');
  const [savingPromo, setSavingPromo] = useState<boolean>(false);

  // Paid to Staff form state
  const [editingStaff, setEditingStaff] = useState<StaffPayment | null>(null);
  const [staffName, setStaffName] = useState<string>('');
  const [staffPhone, setStaffPhone] = useState<string>('');
  const [staffAmount, setStaffAmount] = useState<string>('');
  const [savingStaff, setSavingStaff] = useState<boolean>(false);

  // Expenses form state
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [expenseDesc, setExpenseDesc] = useState<string>('');
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [expenseReceipt, setExpenseReceipt] = useState<string>('');
  const [savingExpense, setSavingExpense] = useState<boolean>(false);

  const yesterdayStr = addDaysToDateStr(todayStr, -1);

  const loadExtraData = useCallback(() => {
    Promise.all([
      fetchWalkInHistory().catch(() => []),
      fetchWalkInPromotions(effectiveDate).catch(() => []),
      fetchGrandTotal(effectiveDate, effectiveDate).catch(() => null),
      fetchStock(todayStr).catch(() => null),
      fetchStaffPaymentsByDate(yesterdayStr).catch(() => []),
    ]).then(([hist, promos, gt, st, yStaff]) => {
      setWalkInHistory(hist);
      setPromotions(promos);
      if (gt) {
        setStaffPayments(gt.staffPayments || []);
        setExpenses(gt.expenses || []);
      }
      if (st) {
        setStockItems(st.items || []);
      }
      setYesterdayStaff(yStaff);
    });
  }, [effectiveDate, todayStr, yesterdayStr]);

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
      (items) => setPendingPayments(items),
      (err) => onNotify('error', 'Failed to load pending payments', err.message)
    );

    loadExtraData();

    return () => {
      unsubPayments();
      unsubWalkIns();
      unsubBev();
      unsubPending();
    };
  }, [effectiveDate, onNotify, loadExtraData]);

  useEffect(() => {
    if (initialMemberId && members.length > 0) {
      const found = members.find((m) => m.memberId === initialMemberId);
      if (found) {
        setSelectedMemberId(found.memberId);
        setMemberSearchText(`${found.memberId} — ${found.fullName}`);
        const base = found.monthlyFee > 0 ? found.monthlyFee : 110;
        setMemberAmount(String(base * memberMonths));
        setMemberDropdownOpen(false);
        onClearInitialMemberId?.();
      }
      return;
    }
    if (!selectedMemberId && members.length > 0) {
      const first = members[0];
      setSelectedMemberId(first.memberId);
      setMemberSearchText(`${first.memberId} — ${first.fullName}`);
      setMemberAmount('110');
    }
  }, [initialMemberId, members, selectedMemberId, memberMonths, onClearInitialMemberId]);

  const handleMemberSelectChange = (id: string) => {
    setSelectedMemberId(id);
    const found = members.find((m) => m.memberId === id);
    if (found) {
      setMemberSearchText(`${found.memberId} — ${found.fullName}`);
    }
    const base = found && found.monthlyFee > 0 ? found.monthlyFee : 110;
    setMemberAmount(String(base * memberMonths));
    setMemberDropdownOpen(false);
  };

  const filteredMemberOptions = useMemo(() => {
    const q = memberSearchText.trim().toLowerCase();
    if (!q) return members;
    const selectedLabel = (() => {
      const f = members.find((m) => m.memberId === selectedMemberId);
      return f ? `${f.memberId} — ${f.fullName}`.toLowerCase() : '';
    })();
    if (q === selectedLabel) return members;
    return members.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.memberId.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
    );
  }, [members, memberSearchText, selectedMemberId]);

  const handleMonthsChange = (mCount: number) => {
    setMemberMonths(mCount);
    const found = members.find((m) => m.memberId === selectedMemberId);
    const base = found && found.monthlyFee > 0 ? found.monthlyFee : 110;
    setMemberAmount(String(base * mCount));
  };

  const handleReceiptUpload = async (
    file: File | undefined,
    setter: (val: string) => void
  ) => {
    if (!file) return;
    try {
      const compressed = await compressIdCardImage(file);
      setter(compressed.imageDataUrl);
      onNotify('success', 'Receipt Attached', 'Payment receipt image ready.');
    } catch {
      onNotify('error', 'Receipt Error', 'Failed to process receipt image.');
    }
  };

  const matchingWalkInHistory = useMemo(() => {
    const q = walkInSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return walkInHistory
      .filter(
        (w) =>
          w.customerName.toLowerCase().includes(q) ||
          w.phone.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [walkInHistory, walkInSearchQuery]);

  const customStockItems = useMemo(
    () => stockItems.filter((s) => s.isCustom || s.category === 'Other'),
    [stockItems]
  );

  const selectedProteinObj = useMemo(
    () => PROTEIN_PRESETS.find((p) => p.name === proteinChoice) || PROTEIN_PRESETS[0],
    [proteinChoice]
  );

  const resolvedBevItemName = useMemo(() => {
    if (bevCategory === 'Water') return 'Water';
    if (bevCategory === 'Drinks') return drinkUnitPrice === 7 ? 'Yellow Drink' : drink5Choice;
    if (bevCategory === 'Proteins') return proteinChoice;
    return bevItemName || (customStockItems[0]?.itemName ?? 'Other');
  }, [bevCategory, drinkUnitPrice, drink5Choice, proteinChoice, bevItemName, customStockItems]);

  const computedBeverageTotal = useMemo(() => {
    const qty = Math.max(1, Math.round(Number(bevQty) || 1));
    if (bevCategory === 'Water') return qty * WATER_PRICE;
    if (bevCategory === 'Drinks') return qty * drinkUnitPrice;
    if (bevCategory === 'Proteins') return qty * selectedProteinObj.price;
    const found = stockItems.find(
      (s) => s.itemName.toLowerCase() === resolvedBevItemName.toLowerCase()
    );
    const unit = found ? found.unitPrice : Math.max(0, Math.round(Number(customItemPrice) || 0));
    return qty * unit;
  }, [bevCategory, bevQty, drinkUnitPrice, selectedProteinObj, stockItems, resolvedBevItemName, customItemPrice]);

  const buckets = useMemo(() => {
    const membersCash = memberPayments.filter((p) => p.paymentMethod === 'Cash');
    const membersScan = memberPayments.filter((p) => p.paymentMethod === 'Scan');
    const walkInCash = walkIns.filter((w) => w.paymentMethod === 'Cash');
    const walkInScan = walkIns.filter((w) => w.paymentMethod === 'Scan');
    const bevCash = beverageSales.filter((b) => b.paymentMethod === 'Cash');
    const bevScan = beverageSales.filter((b) => b.paymentMethod === 'Scan');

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
      membersCashTotal: sumPayments(membersCash),
      membersScanTotal: sumPayments(membersScan),
      walkInCashTotal: sumWalkIns(walkInCash),
      walkInScanTotal: sumWalkIns(walkInScan),
      bevCashSelectedTotal: sumBev(bevCash.filter((b) => b.category === bevCategory)),
      bevScanSelectedTotal: sumBev(bevScan.filter((b) => b.category === bevCategory)),
      pendingTotal: pendingPayments.reduce((s, p) => s + (p.pendingAmount || 0), 0),
      staffTotal: staffPayments.reduce((s, p) => s + (p.amount || 0), 0),
      expensesTotal: expenses.reduce((s, e) => s + (e.amount || 0), 0),
    };
  }, [memberPayments, walkIns, beverageSales, pendingPayments, staffPayments, expenses, bevCategory]);

  const activeTotalInfo = useMemo(() => {
    if (activeTab === 'members-cash') return { label: 'Total Members Cash', amount: buckets.membersCashTotal, count: buckets.membersCash.length };
    if (activeTab === 'members-scan') return { label: 'Total Members Scan', amount: buckets.membersScanTotal, count: buckets.membersScan.length };
    if (activeTab === 'walkin-cash') return { label: 'Total Walk-in Cash', amount: buckets.walkInCashTotal, count: buckets.walkInCash.length };
    if (activeTab === 'walkin-scan') return { label: 'Total Walk-in Scan', amount: buckets.walkInScanTotal, count: buckets.walkInScan.length };
    if (activeTab === 'walkin-promotion') return { label: 'Walk-in Promotions', amount: 0, count: promotions.length };
    if (activeTab === 'beverage-cash') return { label: `Total ${bevCategory} Cash`, amount: buckets.bevCashSelectedTotal, count: buckets.bevCash.filter((b) => b.category === bevCategory).length };
    if (activeTab === 'beverage-scan') return { label: `Total ${bevCategory} Scan`, amount: buckets.bevScanSelectedTotal, count: buckets.bevScan.filter((b) => b.category === bevCategory).length };
    if (activeTab === 'pending-payments') return { label: 'Total Pending Payment', amount: buckets.pendingTotal, count: pendingPayments.length };
    if (activeTab === 'paid-to-staff') return { label: 'Total Amount with Staff', amount: buckets.staffTotal, count: staffPayments.length };
    return { label: 'Total Expenses', amount: buckets.expensesTotal, count: expenses.length };
  }, [activeTab, buckets, bevCategory, pendingPayments.length, promotions.length, staffPayments.length, expenses.length]);

  // Handlers
  const handleSaveMemberPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMemberId) return;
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
          receiptDataUrl: memberReceipt,
        });
        setEditingMemberPay(null);
        onNotify('success', 'Payment Updated', `${formatPKR(amt)} (${method})`);
      } else {
        await createMemberPayment({
          memberId: selectedMemberId,
          amount: amt,
          paymentMethod: method,
          paymentDate: effectiveDate,
          note: memberNote.trim(),
          months: memberMonths,
          receiptDataUrl: memberReceipt,
        });
        onNotify(
          'success',
          'Payment Added & Renewed',
          `${formatPKR(amt)} (${method}) · Extended ${memberMonths} month(s).`
        );
      }
      setMemberNote('');
      setMemberReceipt('');
      setMemberMonths(1);
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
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
          receiptDataUrl: walkInReceipt,
        });
        setEditingWalkIn(null);
        onNotify('success', 'Walk-in Updated', `${name} · ${formatPKR(WALKIN_FEE)}`);
      } else {
        await createWalkInCustomer({
          customerName: name,
          phone,
          paymentMethod: method,
          amount: WALKIN_FEE,
          receiptDataUrl: walkInReceipt,
          visitDate: effectiveDate,
        });
        onNotify('success', 'Walk-in Added', `${name} · ${formatPKR(WALKIN_FEE)} (${method})`);
      }
      setWalkInName('');
      setWalkInPhone('');
      setWalkInReceipt('');
      setWalkInSearchQuery('');
      loadExtraData();
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingWalkIn(false);
    }
  };

  const handleAddPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = promoName.trim();
    const phone = promoPhone.trim();
    if (!name || !phone) return;
    setSavingPromo(true);
    try {
      await createWalkInPromotion({
        customerName: name,
        phone,
        promotionType: promoType,
        receiptDataUrl: promoReceipt,
        visitDate: effectiveDate,
      });
      setPromoName('');
      setPromoPhone('');
      setPromoReceipt('');
      onNotify('success', 'Promotion Walk-in Added', `${name} · ${promoType}`);
      loadExtraData();
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingPromo(false);
    }
  };

  const handleSaveBeverageSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = activeTab === 'beverage-scan' ? 'Scan' : 'Cash';
    const qty = Math.max(1, Math.round(Number(bevQty) || 1));
    const amt = computedBeverageTotal;
    const label = resolvedBevItemName;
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
          receiptDataUrl: bevReceipt,
        });
        setEditingBev(null);
        onNotify('success', 'Sale Updated', `${label} × ${qty} · ${formatPKR(amt)}`);
      } else {
        await createBeverageSale({
          category: bevCategory,
          itemName: label,
          quantity: qty,
          amount: amt,
          paymentMethod: method,
          receiptDataUrl: bevReceipt,
          saleDate: effectiveDate,
          ...(bevCategory === 'Proteins' && proteinNote.trim() && proteinMemberId
            ? { memberId: proteinMemberId, note: proteinNote.trim() }
            : {}),
        });
        const pendingAdded = bevCategory === 'Proteins' && proteinNote.trim() && proteinMemberId;
        onNotify(
          'success',
          `${bevCategory} Sale Added`,
          pendingAdded
            ? `${label} × ${qty} · ${formatPKR(amt)} (Stock & Pending Payment updated)`
            : `${label} × ${qty} · ${formatPKR(amt)} (Stock updated)`
        );
      }
      setBevQty('1');
      setBevReceipt('');
      setProteinNote('');
      loadExtraData();
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingBev(false);
    }
  };

  const handleSaveStaffPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (role === 'staff') {
      onNotify('error', 'Restricted', 'Amount with Staff can only be updated by Sharwan or Admin.');
      return;
    }
    const name = staffName.trim();
    const phone = staffPhone.trim();
    const amt = Math.max(0, Math.round((Number(staffAmount) || 0) * 100) / 100);
    if (!name || !phone || amt <= 0) return;
    setSavingStaff(true);
    try {
      if (editingStaff) {
        await updateStaffPayment(editingStaff.id, { staffName: name, phone, amount: amt, paymentDate: editingStaff.paymentDate });
        setEditingStaff(null);
      } else {
        await createStaffPayment({ staffName: name, phone, amount: amt, paymentDate: effectiveDate });
      }
      setStaffName('');
      setStaffPhone('');
      setStaffAmount('');
      onNotify('success', 'Staff Payment Saved', `${name} · ${formatPKR(amt)}`);
      loadExtraData();
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingStaff(false);
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const desc = expenseDesc.trim();
    const amt = Math.max(0, Math.round((Number(expenseAmount) || 0) * 100) / 100);
    if (!desc || amt <= 0) return;
    setSavingExpense(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, {
          description: desc,
          amount: amt,
          expenseDate: editingExpense.expenseDate,
          receiptDataUrl: expenseReceipt,
        });
        setEditingExpense(null);
      } else {
        await createExpense({ description: desc, amount: amt, expenseDate: effectiveDate, receiptDataUrl: expenseReceipt });
      }
      setExpenseDesc('');
      setExpenseAmount('');
      setExpenseReceipt('');
      onNotify('success', 'Expense Saved', `${desc} · ${formatPKR(amt)}`);
      loadExtraData();
    } catch (err) {
      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingExpense(false);
    }
  };

  const handlePayPending = async (mode: 'full' | 'custom') => {
    if (!payTarget) return;
    const customAmt = Math.max(0, Math.round(Number(customPayAmount) || 0));
    if (mode === 'custom' && customAmt <= 0) return;
    setPayingPending(true);
    try {
      const res = await payPendingPayment(payTarget.id, {
        mode,
        customAmount: mode === 'custom' ? customAmt : undefined,
        paymentDate: effectiveDate,
        paymentMethod: pendingPayMethod,
      });
      onNotify(
        'success',
        res.cleared ? 'Pending Cleared' : 'Partial Pending Paid',
        `${payTarget.fullName} paid ${formatPKR(res.paidAmount)} (${pendingPayMethod}).`
      );
      setPayTarget(null);
      setCustomPayAmount('');
    } catch (err) {
      onNotify('error', 'Payment Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setPayingPending(false);
    }
  };

  const tabs: { id: PaymentsTab; label: string; icon: React.ComponentType<{ className?: string }>; count: number }[] = [
    { id: 'members-cash', label: 'Members Cash', icon: Banknote, count: buckets.membersCash.length },
    { id: 'members-scan', label: 'Members Scan', icon: QrCode, count: buckets.membersScan.length },
    { id: 'walkin-cash', label: 'Walk-in Cash', icon: UserCheck, count: buckets.walkInCash.length },
    { id: 'walkin-scan', label: 'Walk-in Scan', icon: QrCode, count: buckets.walkInScan.length },
    { id: 'walkin-promotion', label: 'Walk-in Promotion', icon: Gift, count: promotions.length },
    { id: 'beverage-cash', label: 'Drinks/Protein Cash', icon: Droplets, count: buckets.bevCash.length },
    { id: 'beverage-scan', label: 'Drinks/Protein Scan', icon: CupSoda, count: buckets.bevScan.length },
    { id: 'pending-payments', label: 'Pending Payment', icon: Clock, count: pendingPayments.length },
    { id: 'paid-to-staff', label: 'Amount with Staff', icon: UserMinus, count: staffPayments.length },
    { id: 'expenses', label: 'Expenses', icon: Receipt, count: expenses.length },
  ];

  const isMemberTab = activeTab === 'members-cash' || activeTab === 'members-scan';
  const isWalkInTab = activeTab === 'walkin-cash' || activeTab === 'walkin-scan';
  const isScanTab = activeTab === 'members-scan' || activeTab === 'walkin-scan' || activeTab === 'beverage-scan';
  const isBeverageTab = activeTab === 'beverage-cash' || activeTab === 'beverage-scan';

  const activeMemberList = activeTab === 'members-cash' ? buckets.membersCash : buckets.membersScan;
  const activeWalkInList = activeTab === 'walkin-cash' ? buckets.walkInCash : buckets.walkInScan;
  const activeBevList = (activeTab === 'beverage-cash' ? buckets.bevCash : buckets.bevScan).filter(
    (b) => b.category === bevCategory
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Payments &amp; Stock Ledger
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Record memberships, walk-ins, promotions, drinks/proteins, pending balances, staff payouts, and expenses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 self-start md:self-auto">
          {role === 'admin' && (
            <div className="flex items-center gap-2 bg-[#0B1224] border border-blue-400/15 rounded-xl px-3.5 py-2.5">
              <CalendarDays className="w-4 h-4 text-zinc-300" />
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-mono text-white focus:outline-none"
              />
            </div>
          )}

          <div className="rounded-xl px-5 py-2.5 border bg-[#0B1224] border-blue-400/20 flex items-center gap-3">
            <Wallet className="w-5 h-5 text-sky-300" />
            <div>
              <p className="text-[11px] uppercase tracking-wider text-zinc-300 font-medium">
                {activeTotalInfo.label} ({activeTotalInfo.count})
              </p>
              <p className="text-xl font-bold font-mono tabular-nums text-white">
                {activeTab === 'walkin-promotion'
                  ? `${promotions.length} Visitors`
                  : formatPKR(activeTotalInfo.amount)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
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
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
                  : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              <span className="px-1.5 py-0.5 text-[11px] font-mono rounded bg-black/20">
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* MEMBER CASH / SCAN FORM */}
      {isMemberTab && (
        <form onSubmit={handleSaveMemberPayment} className="gym-card rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white font-display">
              {editingMemberPay ? `Edit Member Payment · ${editingMemberPay.fullName}` : `Add Member ${isScanTab ? 'Scan' : 'Cash'} Payment`}
            </h3>
            {editingMemberPay && (
              <button type="button" onClick={() => setEditingMemberPay(null)} className="text-xs text-zinc-400 hover:text-white cursor-pointer">
                Cancel
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-3 relative">
              <label className="block text-xs text-zinc-300 mb-1">Member * (Search or Select)</label>
              <input
                type="text"
                value={memberSearchText}
                onFocus={() => setMemberDropdownOpen(true)}
                onBlur={() => setTimeout(() => setMemberDropdownOpen(false), 180)}
                onChange={(e) => {
                  setMemberSearchText(e.target.value);
                  setMemberDropdownOpen(true);
                }}
                placeholder="Type name, ID, or phone..."
                className="w-full px-3 py-2.5 text-sm bg-slate-100 border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-500 font-medium focus:outline-none focus:border-blue-500"
              />
              {memberDropdownOpen && (
                <div className="absolute z-40 left-0 right-0 mt-1 max-h-60 overflow-y-auto rounded-xl bg-white border border-slate-300 shadow-2xl divide-y divide-slate-200">
                  {filteredMemberOptions.length === 0 ? (
                    <div className="px-3 py-2.5 text-xs text-slate-500">No matching members</div>
                  ) : (
                    filteredMemberOptions.map((m) => (
                      <button
                        key={m.memberId}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleMemberSelectChange(m.memberId);
                        }}
                        className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                          m.memberId === selectedMemberId
                            ? 'bg-blue-100 text-blue-900 font-semibold'
                            : 'text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span className="truncate">
                          <span className="font-mono text-slate-500 mr-1.5">{m.memberId}</span>
                          {m.fullName}
                        </span>
                        <span className="font-mono text-[10px] text-slate-500 shrink-0">{m.phone}</span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-300 mb-1">Months</label>
              <select
                value={memberMonths}
                onChange={(e) => handleMonthsChange(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
              >
                <option value={1}>1 Month</option>
                <option value={3}>3 Months</option>
                <option value={6}>6 Months</option>
                <option value={12}>12 Months</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-300 mb-1">Amount (RM) *</label>
              <input
                type="number"
                min={0}
                required
                value={memberAmount}
                onChange={(e) => setMemberAmount(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs text-zinc-300 mb-1">Note / Pending (Optional)</label>
              <input
                type="text"
                value={memberNote}
                onChange={(e) => setMemberNote(e.target.value)}
                placeholder="e.g. 50 RM pending"
                className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={savingMemberPay || members.length === 0}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-sm font-semibold rounded-xl cursor-pointer"
              >
                {savingMemberPay ? <Loader2 className="w-4 h-4 animate-spin" /> : editingMemberPay ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>{editingMemberPay ? 'Update' : 'Add'}</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/10 border border-sky-400/25 rounded-lg cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{memberReceipt ? 'Receipt Attached (Change)' : 'Upload Payment Receipt'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleReceiptUpload(e.target.files?.[0], setMemberReceipt)} />
            </label>
            {memberReceipt && <button type="button" onClick={() => setMemberReceipt('')} className="text-xs text-red-400 cursor-pointer">Remove</button>}
          </div>
        </form>
      )}

      {/* WALK-IN CASH / SCAN FORM (with returning customer search) */}
      {isWalkInTab && (
        <form onSubmit={handleSaveWalkInPayment} className="gym-card rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white font-display">
              {editingWalkIn ? `Edit Walk-in · ${editingWalkIn.customerName}` : `Add Walk-in ${isScanTab ? 'Scan' : 'Cash'} (7 RM)`}
            </h3>
            {!editingWalkIn && (
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={walkInSearchQuery}
                  onChange={(e) => setWalkInSearchQuery(e.target.value)}
                  placeholder="Search returning walk-in..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#060B18] border border-blue-500/70 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
                />
                {matchingWalkInHistory.length > 0 && (
                  <div className="absolute z-30 left-0 right-0 mt-1 rounded-xl bg-[#0D162C] border border-blue-400/30 shadow-xl overflow-hidden">
                    {matchingWalkInHistory.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => {
                          setWalkInName(h.customerName);
                          setWalkInPhone(h.phone);
                          setWalkInSearchQuery('');
                        }}
                        className="w-full px-3 py-2 text-left text-xs hover:bg-blue-600/25 flex items-center justify-between text-white cursor-pointer"
                      >
                        <span className="font-semibold">{h.customerName}</span>
                        <span className="font-mono text-zinc-400">{h.phone}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs text-zinc-300 mb-1">Customer Name *</label>
              <input type="text" required value={walkInName} onChange={(e) => setWalkInName(e.target.value)} placeholder="Customer name" className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400" />
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs text-zinc-300 mb-1">Phone Number *</label>
              <input type="tel" required value={walkInPhone} onChange={(e) => setWalkInPhone(e.target.value)} placeholder="011-1235678" className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white focus:outline-none focus:border-blue-400" />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs text-zinc-300 mb-1">Walk-in Fee</label>
              <div className="px-3 py-2.5 text-sm font-mono font-bold bg-[#060B18] border border-blue-400/15 rounded-xl text-emerald-400">7 RM</div>
            </div>
            <div className="md:col-span-2">
              <button type="submit" disabled={savingWalkIn} className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-sm font-semibold rounded-xl cursor-pointer">
                {savingWalkIn ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>{editingWalkIn ? 'Update' : 'Add'}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/10 border border-sky-400/25 rounded-lg cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{walkInReceipt ? 'Receipt Attached (Change)' : 'Upload Payment Receipt'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleReceiptUpload(e.target.files?.[0], setWalkInReceipt)} />
            </label>
            {walkInReceipt && <button type="button" onClick={() => setWalkInReceipt('')} className="text-xs text-red-400 cursor-pointer">Remove</button>}
          </div>
        </form>
      )}

      {/* WALK-IN BY PROMOTION TAB */}
      {activeTab === 'walkin-promotion' && (
        <form onSubmit={handleAddPromo} className="gym-card rounded-xl p-5 space-y-4">
          <h3 className="text-sm font-semibold text-white font-display">Add Walk-in By Promotion</h3>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs text-zinc-300 mb-1">Customer Name *</label>
              <input type="text" required value={promoName} onChange={(e) => setPromoName(e.target.value)} placeholder="Customer name" className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs text-zinc-300 mb-1">Phone Number *</label>
              <input type="tel" required value={promoPhone} onChange={(e) => setPromoPhone(e.target.value)} placeholder="011-1235678" className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white" />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs text-zinc-300 mb-1">Promotion Type *</label>
              <select value={promoType} onChange={(e) => setPromoType(e.target.value as PromotionType)} className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white">
                {PROMO_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <button type="submit" disabled={savingPromo} className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-sm font-semibold rounded-xl cursor-pointer">
                {savingPromo ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                <span>Add</span>
              </button>
            </div>
          </div>
          <div className="flex items-center gap-3 pt-1">
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/10 border border-sky-400/25 rounded-lg cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{promoReceipt ? 'Receipt Attached (Change)' : 'Upload Receipt / Proof'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={(e) => handleReceiptUpload(e.target.files?.[0], setPromoReceipt)} />
            </label>
            {promoReceipt && <button type="button" onClick={() => setPromoReceipt('')} className="text-xs text-red-400 cursor-pointer">Remove</button>}
          </div>
        </form>
      )}

      {/* DRINKS / WATER / PROTEINS / CUSTOM ITEMS */}
      {isBeverageTab && (
        <>
          <div className="flex flex-wrap gap-2">
            {(['Water', 'Drinks', 'Proteins', 'Other'] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setEditingBev(null);
                  setBevCategory(cat);
                  if (cat === 'Other' && customStockItems[0]) {
                    setBevItemName(customStockItems[0].itemName);
                    setCustomItemPrice(String(customStockItems[0].unitPrice));
                  }
                }}
                className={`px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer ${
                  bevCategory === cat ? 'bg-blue-600 border-blue-400/50 text-white' : 'bg-[#0B1224] border-blue-400/15 text-zinc-400'
                }`}
              >
                {cat === 'Water' ? 'Water (2 RM)' : cat === 'Drinks' ? 'Drinks (5 / 7 RM)' : cat === 'Proteins' ? 'Protein & Supplements' : 'Other Items'}
              </button>
            ))}
          </div>

          <form onSubmit={handleSaveBeverageSale} className="gym-card rounded-xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white font-display">
              Add {bevCategory} {isScanTab ? 'Scan' : 'Cash'} Sale
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              {bevCategory === 'Water' && (
                <div className="md:col-span-5">
                  <label className="block text-xs text-zinc-300 mb-1">Item</label>
                  <div className="px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-emerald-400">Water · 2 RM</div>
                </div>
              )}

              {bevCategory === 'Drinks' && (
                <>
                  <div className="md:col-span-3">
                    <label className="block text-xs text-zinc-300 mb-1">Drink Price *</label>
                    <select value={drinkUnitPrice} onChange={(e) => setDrinkUnitPrice(Number(e.target.value))} className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white">
                      <option value={7}>7 RM (Yellow Drink)</option>
                      <option value={5}>5 RM (Flavors)</option>
                    </select>
                  </div>
                  <div className="md:col-span-4">
                    <label className="block text-xs text-zinc-300 mb-1">Drink Name *</label>
                    {drinkUnitPrice === 7 ? (
                      <div className="px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white">Yellow Drink</div>
                    ) : (
                      <select value={drink5Choice} onChange={(e) => setDrink5Choice(e.target.value)} className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white">
                        {DRINK_5_OPTIONS.map((d) => <option key={d} value={d}>{d}</option>)}
                      </select>
                    )}
                  </div>
                </>
              )}

              {bevCategory === 'Proteins' && (
                <div className="md:col-span-5">
                  <label className="block text-xs text-zinc-300 mb-1">Select Protein / Supplement *</label>
                  <select value={proteinChoice} onChange={(e) => setProteinChoice(e.target.value)} className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white">
                    {PROTEIN_PRESETS.map((p) => <option key={p.name} value={p.name}>{p.name} — {p.price} RM</option>)}
                  </select>
                </div>
              )}

              {bevCategory === 'Other' && (
                <div className="md:col-span-5">
                  <label className="block text-xs text-zinc-300 mb-1">Select Admin-Added Item *</label>
                  <select
                    value={bevItemName}
                    onChange={(e) => {
                      setBevItemName(e.target.value);
                      const found = customStockItems.find((s) => s.itemName === e.target.value);
                      if (found) setCustomItemPrice(String(found.unitPrice));
                    }}
                    className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
                  >
                    {customStockItems.length === 0 ? <option value="">No custom items yet (Admin can add in Current Stock)</option> : customStockItems.map((s) => <option key={s.id} value={s.itemName}>{s.itemName} — {s.unitPrice} RM</option>)}
                  </select>
                </div>
              )}

              <div className="md:col-span-2">
                <label className="block text-xs text-zinc-300 mb-1">Qty *</label>
                <input type="number" min={1} required value={bevQty} onChange={(e) => setBevQty(e.target.value)} className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white" />
              </div>

              <div className="md:col-span-1">
                <label className="block text-xs text-zinc-300 mb-1">Total</label>
                <div className="py-2.5 text-xs font-mono font-bold text-emerald-400 whitespace-nowrap">{formatPKR(computedBeverageTotal)}</div>
              </div>

              <div className="md:col-span-2">
                <button type="submit" disabled={savingBev} className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-sm font-semibold rounded-xl cursor-pointer">
                  {savingBev ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                  <span>{editingBev ? 'Update' : 'Add'}</span>
                </button>
              </div>
            </div>

            {bevCategory === 'Proteins' && !editingBev && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-blue-400/10">
                <div className="md:col-span-5">
                  <label className="block text-xs text-zinc-300 mb-1">
                    Member (Optional — required if adding pending note)
                  </label>
                  <select
                    value={proteinMemberId}
                    onChange={(e) => setProteinMemberId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
                  >
                    <option value="">-- Walk-in / No Pending --</option>
                    {members.map((m) => (
                      <option key={m.memberId} value={m.memberId}>
                        {m.memberId} — {m.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="md:col-span-7">
                  <label className="block text-xs text-zinc-300 mb-1">
                    Note / Pending Payment (Optional, syncs to Pending Payment tab)
                  </label>
                  <input
                    type="text"
                    value={proteinNote}
                    onChange={(e) => setProteinNote(e.target.value)}
                    placeholder="e.g. 50 RM pending"
                    className="w-full px-3 py-2 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500"
                  />
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/10 border border-sky-400/25 rounded-lg cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{bevReceipt ? 'Receipt Attached (Change)' : 'Upload Payment Receipt'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleReceiptUpload(e.target.files?.[0], setBevReceipt)} />
              </label>
              {bevReceipt && <button type="button" onClick={() => setBevReceipt('')} className="text-xs text-red-400 cursor-pointer">Remove</button>}
            </div>
          </form>
        </>
      )}

      {/* AMOUNT WITH STAFF TAB */}
      {activeTab === 'paid-to-staff' && (
        <div className="space-y-4">
          {/* Yesterday Amount with Staff Summary Box (First) */}
          <div className="gym-card rounded-2xl p-5 border border-orange-500/30 bg-orange-500/[0.04] flex items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-semibold text-orange-300">
                Yesterday Amount with Staff ({formatDisplayDate(yesterdayStr)})
              </p>
              <p className="text-xl font-bold font-mono text-orange-300">
                {formatPKR(yesterdayStaff.reduce((s, p) => s + (p.amount || 0), 0))}
              </p>
              <p className="text-[11px] text-zinc-400">{yesterdayStaff.length} entries recorded yesterday</p>
            </div>
            <Clock className="w-6 h-6 text-orange-300 shrink-0" />
          </div>

          {role === 'admin' ? (
            <form onSubmit={handleSaveStaffPayment} className="gym-card rounded-xl p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white font-display">Add Amount with Staff</h3>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4"><input type="text" required value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Staff name" className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white" /></div>
                <div className="md:col-span-3"><input type="tel" required value={staffPhone} onChange={(e) => setStaffPhone(e.target.value)} placeholder="011-1235678" className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white" /></div>
                <div className="md:col-span-3"><input type="number" step="0.01" min="0.01" required value={staffAmount} onChange={(e) => setStaffAmount(e.target.value)} placeholder="Amount (RM, e.g. 20.50)" className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white" /></div>
                <div className="md:col-span-2"><button type="submit" disabled={savingStaff} className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-sm font-semibold rounded-xl cursor-pointer">{editingStaff ? 'Update' : 'Add'}</button></div>
              </div>
            </form>
          ) : (
            <div className="gym-card rounded-xl px-4 py-3 text-xs text-amber-300 border border-amber-400/30 bg-amber-500/10">
              Read-only view: Amount with Staff can only be added or edited by Sharwan or Admin.
            </div>
          )}

          <div className="gym-card rounded-xl divide-y divide-white/8">
            {staffPayments.map((sp) => (
              <div key={sp.id} className="px-5 py-3.5 flex items-center justify-between">
                <div><span className="text-sm font-semibold text-white">{sp.staffName}</span> <span className="text-xs font-mono text-zinc-400 ml-2">{sp.phone}</span></div>
                <div className="flex items-center gap-2.5">
                  <span className="text-sm font-mono font-bold text-red-400">{formatPKR(sp.amount)}</span>
                  {role === 'admin' && (
                    <>
                      <button type="button" onClick={() => { setEditingStaff(sp); setStaffName(sp.staffName); setStaffPhone(sp.phone); setStaffAmount(String(sp.amount)); }} className="p-1.5 text-zinc-300 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                      <button type="button" onClick={async () => { await deleteStaffPayment(sp.id); loadExtraData(); }} className="p-1.5 text-red-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* EXPENSES TAB */}
      {activeTab === 'expenses' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveExpense} className="gym-card rounded-xl p-5 space-y-3">
            <h3 className="text-sm font-semibold text-white font-display">Add Expense</h3>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-7"><input type="text" required value={expenseDesc} onChange={(e) => setExpenseDesc(e.target.value)} placeholder="What was the expense for?" className="w-full px-3 py-2.5 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white" /></div>
              <div className="md:col-span-3"><input type="number" step="0.01" min="0.01" required value={expenseAmount} onChange={(e) => setExpenseAmount(e.target.value)} placeholder="Amount (RM, e.g. 12.50)" className="w-full px-3 py-2.5 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white" /></div>
              <div className="md:col-span-2"><button type="submit" disabled={savingExpense} className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-sm font-semibold rounded-xl cursor-pointer">{editingExpense ? 'Update' : 'Add'}</button></div>
            </div>
            <div className="flex items-center gap-3 pt-1">
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-300 bg-sky-500/10 border border-sky-400/25 rounded-lg cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{expenseReceipt ? 'Receipt Attached (Change)' : 'Upload Expense Receipt'}</span>
                <input type="file" accept="image/*" className="hidden" onChange={(e) => handleReceiptUpload(e.target.files?.[0], setExpenseReceipt)} />
              </label>
              {expenseReceipt && <button type="button" onClick={() => setExpenseReceipt('')} className="text-xs text-red-400 cursor-pointer">Remove</button>}
            </div>
          </form>
          <div className="gym-card rounded-xl divide-y divide-white/8">
            {expenses.map((ex) => {
              const editLocked = role === 'staff' && isOlderThan24Hours(ex.createdAt);
              return (
                <div key={ex.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-semibold text-white">{ex.description}</span>
                    {ex.createdAt && (
                      <p className="text-[11px] font-mono text-zinc-400 mt-0.5">{formatMalaysiaDateTime(ex.createdAt)}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5">
                    {ex.receiptDataUrl && (
                      <button type="button" onClick={() => setReceiptPreview(ex.receiptDataUrl!)} className="text-xs font-semibold text-sky-300 hover:underline cursor-pointer">View Receipt</button>
                    )}
                    <span className="text-sm font-mono font-bold text-red-400">{formatPKR(ex.amount)}</span>
                    <button type="button" disabled={editLocked} onClick={() => { setEditingExpense(ex); setExpenseDesc(ex.description); setExpenseAmount(String(ex.amount)); setExpenseReceipt(ex.receiptDataUrl || ''); }} className="p-1.5 text-zinc-300 disabled:opacity-35 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                    {role === 'admin' && <button type="button" onClick={async () => { await deleteExpense(ex.id); loadExtraData(); }} className="p-1.5 text-red-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* LISTS FOR MEMBERS, WALK-INS, PROMOTIONS, BEVERAGES, PENDING */}
      {(isMemberTab || isWalkInTab || activeTab === 'walkin-promotion' || isBeverageTab || activeTab === 'pending-payments') && (
        <div className="gym-card rounded-xl overflow-hidden">
          {loading ? (
            <div className="p-10 flex items-center justify-center gap-2 text-sm text-zinc-400"><Loader2 className="w-5 h-5 animate-spin" /><span>Loading...</span></div>
          ) : isMemberTab ? (
            activeMemberList.length === 0 ? <div className="p-10 text-center text-xs text-zinc-400"><Users className="w-8 h-8 mx-auto mb-2 text-zinc-600" />No member payments on {formatDisplayDate(effectiveDate)}</div> : (
              <div className="divide-y divide-white/8">
                {activeMemberList.map((p) => {
                  const rawNote = (p.note || '').trim();
                  const isAutoNote =
                    !rawNote ||
                    /^(renewed until\s+\d{4}-\d{2}-\d{2}|pending cleared|partial pending paid)/i.test(
                      rawNote
                    );
                  const hasUserNote = !isAutoNote;
                  const noteNoDates = rawNote.replace(/\d{4}-\d{2}-\d{2}/g, '');
                  const numMatch = hasUserNote
                    ? noteNoDates.match(/(\d+(?:\.\d+)?)\s*(?:rm)?/i)
                    : null;
                  const parsedPending = numMatch ? Number(numMatch[1]) : 0;
                  return (
                    <div key={p.id} className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="text-xs font-mono text-zinc-400 mr-2">{p.memberId}</span>
                        <button type="button" onClick={() => onOpenMemberProfile(p.memberId)} className="text-sm font-semibold text-white hover:underline cursor-pointer">{p.fullName}</button>
                        {p.createdAt && (
                          <p className="text-[11px] font-mono text-zinc-400 mt-0.5">{formatMalaysiaDateTime(p.createdAt)}</p>
                        )}
                        {hasUserNote && <p className="text-xs text-amber-300/90 mt-0.5 truncate max-w-xs sm:max-w-md">{rawNote}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {hasUserNote && (
                          <button
                            type="button"
                            onClick={() =>
                              setNoteDetailModal({
                                title: p.fullName,
                                subtitle: `${p.memberId} · Member ${p.paymentMethod}`,
                                paidAmount: p.amount,
                                pendingAmount: parsedPending,
                                note: rawNote,
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-lg cursor-pointer"
                            title="View Remaining Payment"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        )}
                        {p.receiptDataUrl && <button type="button" onClick={() => setReceiptPreview(p.receiptDataUrl!)} className="text-xs font-semibold text-sky-300 hover:underline cursor-pointer">View Receipt</button>}
                        <span className="text-sm font-mono font-bold text-emerald-400">{formatPKR(p.amount)}</span>
                        {role === 'admin' && activeTab === 'members-cash' && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMemberPay(p);
                              setSelectedMemberId(p.memberId);
                              setMemberSearchText(`${p.memberId} — ${p.fullName}`);
                              setMemberAmount(String(p.amount));
                              setMemberNote(p.note || '');
                              setMemberReceipt(p.receiptDataUrl || '');
                              window.scrollTo({ top: 0, behavior: 'smooth' });
                            }}
                            className="p-1.5 text-zinc-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                            aria-label="Edit member cash payment"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {role === 'admin' && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteMemberPayment(p.id);
                                onNotify('info', 'Payment Deleted', `${p.fullName}'s payment was removed.`);
                              } catch (err) {
                                onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
                              }
                            }}
                            className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                            aria-label="Delete member payment"
                            title="Delete"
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
            activeWalkInList.length === 0 ? <div className="p-10 text-center text-xs text-zinc-400">No walk-in payments on {formatDisplayDate(effectiveDate)}</div> : (
              <div className="divide-y divide-white/8">
                {activeWalkInList.map((w) => (
                  <div key={w.id} className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-3"><span className="text-sm font-semibold text-white">{w.customerName}</span><span className="text-xs font-mono text-zinc-400 flex items-center gap-1"><Phone className="w-3 h-3" />{w.phone}</span></div>
                      {w.createdAt && <p className="text-[11px] font-mono text-zinc-400 mt-0.5">{formatMalaysiaDateTime(w.createdAt)}</p>}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {w.receiptDataUrl && <button type="button" onClick={() => setReceiptPreview(w.receiptDataUrl!)} className="text-xs text-sky-300 hover:underline cursor-pointer">View Receipt</button>}
                      <span className="text-sm font-mono font-bold text-emerald-400">{formatPKR(w.amount)}</span>
                      <button type="button" disabled={role === 'staff' && isOlderThan24Hours(w.createdAt)} onClick={() => { setEditingWalkIn(w); setWalkInName(w.customerName); setWalkInPhone(w.phone); setWalkInReceipt(w.receiptDataUrl || ''); }} className="p-1.5 text-zinc-300 disabled:opacity-35 cursor-pointer"><Pencil className="w-4 h-4" /></button>
                      {role === 'admin' && <button type="button" onClick={() => deleteWalkInCustomer(w.id)} className="p-1.5 text-red-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : activeTab === 'walkin-promotion' ? (
            promotions.length === 0 ? <div className="p-10 text-center text-xs text-zinc-400">No promotion walk-ins recorded today.</div> : (
              <div className="divide-y divide-white/8">
                {promotions.map((pr) => (
                  <div key={pr.id} className="px-5 py-3.5 flex items-center justify-between">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-sm font-semibold text-white">{pr.customerName}</span>
                      <span className="text-xs font-mono text-zinc-400">{pr.phone}</span>
                      <span className="px-2 py-0.5 text-[11px] font-semibold rounded bg-blue-500/20 text-sky-300 border border-blue-400/30">{pr.promotionType}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {pr.receiptDataUrl && <button type="button" onClick={() => setReceiptPreview(pr.receiptDataUrl!)} className="text-xs font-semibold text-sky-300 hover:underline cursor-pointer">View Receipt</button>}
                      {role === 'admin' && <button type="button" onClick={async () => { await deleteWalkInPromotion(pr.id); loadExtraData(); }} className="p-1.5 text-red-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>}
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : isBeverageTab ? (
            activeBevList.length === 0 ? <div className="p-10 text-center text-xs text-zinc-400">No {bevCategory} sales on {formatDisplayDate(effectiveDate)}</div> : (
              <div className="divide-y divide-white/8">
                {activeBevList.map((b) => {
                  const hasNote = Boolean(b.note && b.note.trim());
                  const pendingMatch = b.note ? b.note.match(/Pending:\s*([\d.]+)/i) || b.note.match(/(\d+(?:\.\d+)?)/) : null;
                  const parsedPending = pendingMatch ? Number(pendingMatch[1]) : 0;
                  return (
                    <div key={b.id} className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-sm font-semibold text-white">{b.itemName}</span>
                          <span className="text-xs font-mono text-zinc-400">Qty: {b.quantity}</span>
                        </div>
                        {b.createdAt && <p className="text-[11px] font-mono text-zinc-400 mt-0.5">{formatMalaysiaDateTime(b.createdAt)}</p>}
                        {hasNote && <p className="text-xs text-amber-300/90 mt-0.5 truncate max-w-xs sm:max-w-md">{b.note}</p>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {hasNote && (
                          <button
                            type="button"
                            onClick={() =>
                              setNoteDetailModal({
                                title: `${b.itemName} × ${b.quantity}`,
                                subtitle: `${b.category} · ${b.paymentMethod}`,
                                paidAmount: b.amount,
                                pendingAmount: parsedPending,
                                note: b.note || '',
                              })
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-lg cursor-pointer"
                            title="View Paid vs Pending details"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>View</span>
                          </button>
                        )}
                        {b.receiptDataUrl && <button type="button" onClick={() => setReceiptPreview(b.receiptDataUrl!)} className="text-xs text-sky-300 hover:underline cursor-pointer">View Receipt</button>}
                        <span className="text-sm font-mono font-bold text-emerald-400">{formatPKR(b.amount)}</span>
                        {role === 'admin' && <button type="button" onClick={async () => { await deleteBeverageSale(b.id); loadExtraData(); }} className="p-1.5 text-red-400 cursor-pointer"><Trash2 className="w-4 h-4" /></button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            pendingPayments.length === 0 ? <div className="p-10 text-center text-xs text-zinc-400"><CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto mb-2" />No pending payments</div> : (
              <div className="divide-y divide-white/8">
                {pendingPayments.map((pp) => (
                  <div key={pp.id} className="px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-white/5 border border-white/10 text-zinc-300">
                          {pp.memberId}
                        </span>
                        <span className="text-sm font-bold text-white">{pp.fullName}</span>
                        {pp.phone && (
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-zinc-400">
                            <Phone className="w-3 h-3" />
                            {pp.phone}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-amber-300 mt-0.5">Note: {pp.note}</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className="text-sm font-mono font-bold text-amber-300">{formatPKR(pp.pendingAmount)}</span>
                      <button type="button" onClick={() => { setPayTarget(pp); setCustomPayAmount(String(pp.pendingAmount)); setPendingPayMethod(pp.paymentMethod || 'Cash'); }} className="px-3.5 py-1.5 text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 text-white rounded-lg cursor-pointer">Pay</button>
                      {role === 'admin' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditPendingTarget(pp);
                              setEditPendingAmount(String(pp.pendingAmount));
                              setEditPendingNote(pp.note || '');
                              setEditPendingMethod(pp.paymentMethod || 'Cash');
                            }}
                            className="p-1.5 text-zinc-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
                            aria-label="Edit pending payment"
                            title="Edit"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => deletePendingPayment(pp.id)} className="p-1.5 text-red-400 cursor-pointer" aria-label="Delete pending payment" title="Delete"><Trash2 className="w-4 h-4" /></button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* Pending Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md gym-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white font-display">Pay Pending ({payTarget.fullName})</h3>
              <button type="button" onClick={() => setPayTarget(null)} className="text-zinc-400 cursor-pointer"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <p className="text-xs text-zinc-400 mb-1.5">Payment Method</p>
              <div className="grid grid-cols-2 gap-2">
                {(['Cash', 'Scan'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPendingPayMethod(m)}
                    className={`py-2 text-xs font-semibold rounded-xl border cursor-pointer transition-colors ${
                      pendingPayMethod === m
                        ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white border-blue-400/50'
                        : 'bg-[#060B18] text-zinc-300 border-blue-400/15 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" disabled={payingPending} onClick={() => handlePayPending('full')} className="w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-sm font-bold rounded-xl cursor-pointer">
              Paid Full ({formatPKR(payTarget.pendingAmount)}) · {pendingPayMethod}
            </button>
            <div className="flex gap-2">
              <input type="number" min={1} value={customPayAmount} onChange={(e) => setCustomPayAmount(e.target.value)} placeholder="Custom RM" className="flex-1 px-3 py-2 text-sm font-mono bg-[#060B18] border border-blue-400/20 rounded-xl text-white" />
              <button type="button" disabled={payingPending} onClick={() => handlePayPending('custom')} className="px-4 py-2 bg-blue-600 text-white text-xs font-semibold rounded-xl cursor-pointer">Pay Custom ({pendingPayMethod})</button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Pending Payment Modal (Admin Only) */}
      {editPendingTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setEditPendingTarget(null)}
        >
          <form
            className="w-full max-w-md gym-card rounded-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              e.preventDefault();
              setSavingEditPending(true);
              try {
                await updatePendingPayment(editPendingTarget.id, {
                  pendingAmount: Math.max(0, Number(editPendingAmount) || 0),
                  note: editPendingNote.trim(),
                  paymentMethod: editPendingMethod,
                });
                onNotify('success', 'Pending Updated', `${editPendingTarget.fullName} updated.`);
                setEditPendingTarget(null);
              } catch (err) {
                onNotify('error', 'Update Failed', err instanceof Error ? err.message : String(err));
              } finally {
                setSavingEditPending(false);
              }
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white font-display">
                Edit Pending ({editPendingTarget.fullName})
              </h3>
              <button
                type="button"
                onClick={() => setEditPendingTarget(null)}
                className="text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1">Pending Amount (RM) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={editPendingAmount}
                onChange={(e) => setEditPendingAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-blue-400/20 rounded-xl text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1">Note *</label>
              <input
                type="text"
                required
                value={editPendingNote}
                onChange={(e) => setEditPendingNote(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-blue-400/20 rounded-xl text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-zinc-300 mb-1">Payment Method</label>
              <select
                value={editPendingMethod}
                onChange={(e) => setEditPendingMethod(e.target.value as 'Cash' | 'Scan')}
                className="w-full px-3 py-2 text-sm bg-[#060B18] border border-blue-400/20 rounded-xl text-white"
              >
                <option value="Cash">Cash</option>
                <option value="Scan">Scan</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditPendingTarget(null)}
                className="px-4 py-2 text-xs font-medium text-zinc-300 bg-white/5 hover:bg-white/10 rounded-xl cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEditPending}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-xs font-semibold rounded-xl cursor-pointer"
              >
                {savingEditPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                <span>Save Changes</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Remaining Payment Modal */}
      {noteDetailModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setNoteDetailModal(null)}
        >
          <div
            className="w-full max-w-sm gym-card rounded-2xl p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white font-display">{noteDetailModal.title}</h3>
                <p className="text-xs text-zinc-400">{noteDetailModal.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setNoteDetailModal(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/25 text-center">
              <p className="text-xs text-amber-300">Remaining Payment</p>
              <p className="text-2xl font-bold font-mono text-amber-300 mt-1">{formatPKR(noteDetailModal.pendingAmount)}</p>
            </div>

            <div className="p-3 rounded-xl bg-[#060B18] border border-blue-400/15">
              <p className="text-[11px] text-zinc-400 mb-1">Note</p>
              <p className="text-xs text-white">{noteDetailModal.note}</p>
            </div>

            <button
              type="button"
              onClick={() => setNoteDetailModal(null)}
              className="w-full py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-xl cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Receipt Preview Modal */}
      {receiptPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4" onClick={() => setReceiptPreview(null)}>
          <button type="button" onClick={() => setReceiptPreview(null)} className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white cursor-pointer"><X className="w-5 h-5" /></button>
          <img src={receiptPreview} alt="Payment Receipt" className="max-w-full max-h-[85vh] rounded-xl border border-blue-400/30" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </div>
  );
}
