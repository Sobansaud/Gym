import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Banknote,
  CalendarDays,
  Clock,
  Coins,
  CupSoda,
  Download,
  Droplets,
  Loader2,
  Pencil,
  Phone,
  Plus,
  QrCode,
  Receipt,
  Save,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { addDaysToDateStr, formatDisplayDate, formatPKR, getTodayStr } from '../lib/dateUtils';
import {
  createExpense,
  createStaffPayment,
  deleteExpense,
  deleteStaffPayment,
  fetchGrandTotal,
  fetchMonthlyBackup,
  fetchStaffPaymentsByDate,
  GrandTotalPayload,
  restoreMonthlyBackup,
  submitSharwanRequest,
  updateExpense,
  updateStaffPayment,
} from '../services/gymService';
import { ExpenseRecord, GrandTotalTab, StaffPayment, UserRole } from '../types/gym';

function isOlderThan24Hours(isoDate: string): boolean {
  const createdMs = new Date(isoDate).getTime();
  if (!Number.isFinite(createdMs)) return false;
  return Date.now() - createdMs > 24 * 60 * 60 * 1000;
}

interface GrandTotalPageProps {
  role: UserRole;
  activeTab: GrandTotalTab;
  onTabChange: (tab: GrandTotalTab) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function GrandTotalPage({
  role,
  activeTab,
  onTabChange,
  onNotify,
}: GrandTotalPageProps) {
  const todayStr = getTodayStr();
  const yesterdayStr = addDaysToDateStr(todayStr, -1);
  const [selectedDay, setSelectedDay] = useState<string>(todayStr);
  const [fromDate, setFromDate] = useState<string>(todayStr);
  const [toDate, setToDate] = useState<string>(todayStr);
  const [data, setData] = useState<GrandTotalPayload | null>(null);
  const [yesterdayStaff, setYesterdayStaff] = useState<StaffPayment[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Paid to Staff form
  const [editingStaff, setEditingStaff] = useState<StaffPayment | null>(null);
  const [staffName, setStaffName] = useState<string>('');
  const [staffPhone, setStaffPhone] = useState<string>('');
  const [staffAmount, setStaffAmount] = useState<string>('');
  const [savingStaff, setSavingStaff] = useState<boolean>(false);

  // Expenses form
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [expenseDesc, setExpenseDesc] = useState<string>('');
  const [expenseAmount, setExpenseAmount] = useState<string>('');
  const [savingExpense, setSavingExpense] = useState<boolean>(false);

  // Popup modals for breakdown box details & receipt preview
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [backupMonth, setBackupMonth] = useState<string>(todayStr.slice(0, 7));
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);
  const [importingExcel, setImportingExcel] = useState<boolean>(false);
  const [detailPopup, setDetailPopup] = useState<{
    title: string;
    total: number;
    rows: { label: string; sub?: string; amount: number; receiptDataUrl?: string }[];
  } | null>(null);

  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const backup = await fetchMonthlyBackup(backupMonth);
      const wb = XLSX.utils.book_new();
      const sheetNames = [
        'Members',
        'MemberPayments',
        'WalkIns',
        'WalkInPromotions',
        'BeverageSales',
        'StaffPayments',
        'Expenses',
        'PendingPayments',
        'StockItems',
        'Attendance',
      ];
      sheetNames.forEach((name) => {
        const rows = Array.isArray(backup[name]) ? (backup[name] as Record<string, unknown>[]) : [];
        const ws = XLSX.utils.json_to_sheet(rows.length > 0 ? rows : [{}]);
        XLSX.utils.book_append_sheet(wb, ws, name);
      });
      XLSX.writeFile(wb, `ToughGym_Backup_${backupMonth}.xlsx`);
      onNotify('success', 'Excel Exported', `Saved ToughGym_Backup_${backupMonth}.xlsx`);
    } catch (err) {
      onNotify('error', 'Export Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setExportingExcel(false);
    }
  };

  const handleImportExcel = async (file: File | undefined) => {
    if (!file) return;
    setImportingExcel(true);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const payload: Record<string, unknown[]> = {};
      const sheetNames = [
        'Members',
        'MemberPayments',
        'WalkIns',
        'WalkInPromotions',
        'BeverageSales',
        'StaffPayments',
        'Expenses',
        'PendingPayments',
        'StockItems',
        'Attendance',
      ];
      sheetNames.forEach((name) => {
        const sheet = wb.Sheets[name];
        if (sheet) {
          payload[name] = XLSX.utils.sheet_to_json(sheet);
        }
      });
      const res = await restoreMonthlyBackup(payload);
      const totalRestored = Object.values(res.restored || {}).reduce((a, b) => a + b, 0);
      onNotify('success', 'Data Restored from Excel', `Restored ${totalRestored} records successfully.`);
      loadGrandTotal();
    } catch (err) {
      onNotify('error', 'Restore Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setImportingExcel(false);
    }
  };

  const effectiveFrom =
    role === 'staff'
      ? todayStr
      : activeTab === 'grand-total-summary'
        ? fromDate
        : selectedDay;
  const effectiveTo =
    role === 'staff'
      ? todayStr
      : activeTab === 'grand-total-summary'
        ? toDate
        : selectedDay;

  const loadGrandTotal = useCallback(() => {
    setLoading(true);
    Promise.all([
      fetchGrandTotal(effectiveFrom, effectiveTo),
      fetchStaffPaymentsByDate(yesterdayStr),
    ])
      .then(([res, yestStaff]) => {
        setData(res);
        setYesterdayStaff(yestStaff);
        setLoading(false);
      })
      .catch((err) => {
        setLoading(false);
        onNotify(
          'error',
          'Failed to load grand total',
          err instanceof Error ? err.message : String(err)
        );
      });
  }, [effectiveFrom, effectiveTo, yesterdayStr, onNotify]);

  useEffect(() => {
    loadGrandTotal();
  }, [loadGrandTotal]);

  const totals = useMemo(() => {
    const mp = data?.memberPayments || [];
    const wi = data?.walkIns || [];
    const bev = data?.beverageSales || [];
    const sp = data?.staffPayments || [];
    const exp = data?.expenses || [];

    const memberCash = mp.filter((p) => p.paymentMethod === 'Cash');
    const memberScan = mp.filter((p) => p.paymentMethod === 'Scan');
    const walkInCash = wi.filter((w) => w.paymentMethod === 'Cash');
    const walkInScan = wi.filter((w) => w.paymentMethod === 'Scan');
    const bevCash = bev.filter((b) => b.paymentMethod === 'Cash');
    const bevScan = bev.filter((b) => b.paymentMethod === 'Scan');

    const bevCashNoProtein = bevCash.filter((b) => b.category !== 'Proteins');
    const bevScanNoProtein = bevScan.filter((b) => b.category !== 'Proteins');

    const sum = (arr: { amount: number }[]) => arr.reduce((acc, r) => acc + (r.amount || 0), 0);

    const memberCashSum = sum(memberCash);
    const memberScanSum = sum(memberScan);
    const walkInCashSum = sum(walkInCash);
    const walkInScanSum = sum(walkInScan);
    const bevCashSum = sum(bevCash);
    const bevScanSum = sum(bevScan);
    const bevCashNoProteinSum = sum(bevCashNoProtein);
    const bevScanNoProteinSum = sum(bevScanNoProtein);
    const staffPaidSum = sum(sp);
    const expensesSum = sum(exp);
    const yesterdayStaffSum = sum(yesterdayStaff);

    const cashMembershipWalkIn = memberCashSum + walkInCashSum;
    const scanMembershipWalkIn = memberScanSum + walkInScanSum;
    const cashExceptProtein = cashMembershipWalkIn + bevCashNoProteinSum;
    const scanExceptProtein = scanMembershipWalkIn + bevScanNoProteinSum;

    const totalCashAll = cashMembershipWalkIn + bevCashSum;
    const totalScanAll = scanMembershipWalkIn + bevScanSum;
    const grandTotal = totalCashAll + totalScanAll;
    const combinedCashWithYesterday = totalCashAll + yesterdayStaffSum;
    const combinedGrandTotalWithYesterday = combinedCashWithYesterday + totalScanAll;
    const cashAfterDeductions = combinedCashWithYesterday - staffPaidSum - expensesSum;
    const afterPaidToStaff = cashAfterDeductions + totalScanAll;

    return {
      memberCash,
      memberScan,
      walkInCash,
      walkInScan,
      bevCash,
      bevScan,
      bevCashNoProtein,
      bevScanNoProtein,
      staffPayments: sp,
      expenses: exp,
      memberCashSum,
      memberScanSum,
      walkInCashSum,
      walkInScanSum,
      bevCashSum,
      bevScanSum,
      bevCashNoProteinSum,
      bevScanNoProteinSum,
      staffPaidSum,
      expensesSum,
      yesterdayStaffSum,
      cashMembershipWalkIn,
      scanMembershipWalkIn,
      cashExceptProtein,
      scanExceptProtein,
      totalCashAll,
      totalScanAll,
      grandTotal,
      combinedCashWithYesterday,
      combinedGrandTotalWithYesterday,
      cashAfterDeductions,
      afterPaidToStaff,
    };
  }, [data, yesterdayStaff]);

  const topCornerTotal = useMemo(() => {
    const dayTag = effectiveFrom === todayStr ? 'Today' : formatDisplayDate(effectiveFrom);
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
    if (activeTab === 'cash-all-except-protein') {
      return {
        label: `${dayTag} Cash (Walk-in, Member, Water & Drinks)`,
        amount: totals.cashExceptProtein,
      };
    }
    if (activeTab === 'scan-all-except-protein') {
      return {
        label: `${dayTag} Scan (Walk-in, Member, Water & Drinks)`,
        amount: totals.scanExceptProtein,
      };
    }
    if (activeTab === 'paid-to-staff') {
      return { label: `${dayTag} Amount with Staff`, amount: totals.staffPaidSum };
    }
    if (activeTab === 'yesterday-staff-pay') {
      return {
        label: `Yesterday Amount with Staff (${formatDisplayDate(yesterdayStr)})`,
        amount: totals.yesterdayStaffSum,
      };
    }
    if (activeTab === 'expenses') {
      return { label: `${dayTag} Expenses`, amount: totals.expensesSum };
    }
    return {
      label:
        effectiveFrom === todayStr && effectiveTo === todayStr
          ? 'Grand Total (Today)'
          : `Grand Total (${formatDisplayDate(effectiveFrom)} – ${formatDisplayDate(effectiveTo)})`,
      amount: totals.grandTotal,
    };
  }, [activeTab, totals, effectiveFrom, effectiveTo, todayStr, yesterdayStr]);

  const handleAddStaffPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = staffName.trim();
    const phone = staffPhone.trim();
    const amt = Math.max(0, Math.round((Number(staffAmount) || 0) * 100) / 100);
    if (!name || !phone || amt <= 0) {
      onNotify('error', 'Missing Fields', 'Please enter staff name, phone number, and amount.');
      return;
    }

    setSavingStaff(true);
    try {
      if (editingStaff) {
        await updateStaffPayment(editingStaff.id, {
          staffName: name,
          phone,
          amount: amt,
          paymentDate: editingStaff.paymentDate,
        });
        setEditingStaff(null);
        setStaffName('');
        setStaffPhone('');
        setStaffAmount('');
        onNotify('success', 'Staff Payment Updated', `${name} updated to ${formatPKR(amt)}.`);
      } else {
        await createStaffPayment({
          staffName: name,
          phone,
          amount: amt,
          paymentDate: effectiveFrom,
        });
        setStaffName('');
        setStaffPhone('');
        setStaffAmount('');
        onNotify('success', 'Staff Payment Added', `${name} paid ${formatPKR(amt)}.`);
      }
      loadGrandTotal();
    } catch (err) {
      onNotify('error', 'Failed to Save', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingStaff(false);
    }
  };

  const handleDeleteStaffPayment = async (id: number) => {
    try {
      await deleteStaffPayment(id);
      onNotify('info', 'Staff Payment Removed', 'Staff payment record deleted.');
      loadGrandTotal();
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const desc = expenseDesc.trim();
    const amt = Math.max(0, Math.round(Number(expenseAmount) || 0));
    if (!desc || amt <= 0) {
      onNotify('error', 'Missing Fields', 'Please enter what the expense was for and the amount.');
      return;
    }

    setSavingExpense(true);
    try {
      if (editingExpense) {
        await updateExpense(editingExpense.id, {
          description: desc,
          amount: amt,
          expenseDate: editingExpense.expenseDate,
        });
        setEditingExpense(null);
        setExpenseDesc('');
        setExpenseAmount('');
        onNotify('success', 'Expense Updated', `${desc} · ${formatPKR(amt)}`);
      } else {
        await createExpense({
          description: desc,
          amount: amt,
          expenseDate: effectiveFrom,
        });
        setExpenseDesc('');
        setExpenseAmount('');
        onNotify('success', 'Expense Added', `${desc} · ${formatPKR(amt)}`);
      }
      loadGrandTotal();
    } catch (err) {
      onNotify('error', 'Failed to Save Expense', err instanceof Error ? err.message : String(err));
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (id: number) => {
    try {
      await deleteExpense(id);
      if (editingExpense?.id === id) setEditingExpense(null);
      onNotify('info', 'Expense Removed', 'Expense record deleted.');
      loadGrandTotal();
    } catch (err) {
      onNotify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const tabs: {
    id: GrandTotalTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    {
      id: 'yesterday-staff-pay',
      label: 'Yesterday Amount with Staff',
      icon: Clock,
    },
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
      id: 'cash-all-except-protein',
      label: 'E: Cash (Walk-in, Member, Water & Drinks)',
      icon: Droplets,
    },
    {
      id: 'scan-all-except-protein',
      label: 'F: Scan (Walk-in, Member, Water & Drinks)',
      icon: QrCode,
    },
    {
      id: 'paid-to-staff',
      label: 'G: Amount with Staff',
      icon: UserMinus,
    },
    {
      id: 'expenses',
      label: 'I: Expenses',
      icon: Receipt,
    },
    {
      id: 'grand-total-summary',
      label: 'J: Grand Total',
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
            Synced daily revenue across Membership Fees, Walk-ins, Water / Drinks / Proteins, and Staff payouts.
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

      {/* 8 Tabs (A - H) */}
      {role === 'admin' && (
        <div className="gym-card rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="text-xs font-semibold text-white">Monthly Excel Backup &amp; Restore:</span>
            <input
              type="month"
              value={backupMonth}
              onChange={(e) => setBackupMonth(e.target.value)}
              className="px-3 py-1.5 text-xs font-mono bg-[#060B18] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={exportingExcel}
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-lg cursor-pointer disabled:opacity-50"
            >
              {exportingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>Export Excel</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 rounded-lg cursor-pointer">
              {importingExcel ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>Restore Excel</span>
              <input
                type="file"
                accept=".xlsx,.xls"
                className="hidden"
                disabled={importingExcel}
                onChange={(e) => {
                  handleImportExcel(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-blue-400/15 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
                  : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Calendar Filter for Tabs A - I (Admin only, excluding Yesterday Staff Pay & Grand Total) */}
      {role === 'admin' &&
        activeTab !== 'grand-total-summary' &&
        activeTab !== 'yesterday-staff-pay' && (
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
              className="px-3 py-1.5 text-xs font-mono bg-[#060B18] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            />
          </div>

          <button
            type="button"
            onClick={() => setSelectedDay(todayStr)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white shadow-md shadow-blue-600/20 rounded-lg transition-colors cursor-pointer"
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
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Membership Fee Cash ({totals.memberCash.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-400">
                    {formatPKR(totals.memberCashSum)}
                  </span>
                </div>
                {totals.memberCash.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No membership cash payments.</p>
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
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Walk-in Fee Cash ({totals.walkInCash.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-400">
                    {formatPKR(totals.walkInCashSum)}
                  </span>
                </div>
                {totals.walkInCash.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No walk-in cash payments.</p>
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
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Membership Fee Scan ({totals.memberScan.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-zinc-200">
                    {formatPKR(totals.memberScanSum)}
                  </span>
                </div>
                {totals.memberScan.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No membership scan payments.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.memberScan.map((p) => (
                      <div key={p.id} className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <span className="font-mono text-xs text-zinc-400 mr-2">{p.memberId}</span>
                          <span className="font-medium text-white">{p.fullName}</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {p.receiptDataUrl && (
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(p.receiptDataUrl!)}
                              className="text-xs font-semibold text-sky-300 hover:text-sky-200 hover:underline cursor-pointer"
                            >
                              View Receipt
                            </button>
                          )}
                          <span className="font-mono font-semibold text-zinc-200">
                            {formatPKR(p.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Walk-in Fee Scan ({totals.walkInScan.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-zinc-200">
                    {formatPKR(totals.walkInScanSum)}
                  </span>
                </div>
                {totals.walkInScan.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No walk-in scan payments.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.walkInScan.map((w) => (
                      <div key={w.id} className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div className="min-w-0">
                          <span className="font-medium text-white">{w.customerName}</span>
                          <span className="font-mono text-xs text-zinc-400 ml-2">{w.phone}</span>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {w.receiptDataUrl && (
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(w.receiptDataUrl!)}
                              className="text-xs font-semibold text-sky-300 hover:text-sky-200 hover:underline cursor-pointer"
                            >
                              View Receipt
                            </button>
                          )}
                          <span className="font-mono font-semibold text-zinc-200">
                            {formatPKR(w.amount)}
                          </span>
                        </div>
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
              <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">
                  Water, Drinks &amp; Proteins — Cash ({totals.bevCash.length})
                </span>
                <span className="text-sm font-mono font-bold text-emerald-400">
                  {formatPKR(totals.bevCashSum)}
                </span>
              </div>
              {totals.bevCash.length === 0 ? (
                <p className="p-6 text-xs text-zinc-400">No cash water, drinks, or protein sales.</p>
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
              <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                <span className="text-sm font-semibold text-white">
                  Water, Drinks &amp; Proteins — Scan ({totals.bevScan.length})
                </span>
                <span className="text-sm font-mono font-bold text-zinc-200">
                  {formatPKR(totals.bevScanSum)}
                </span>
              </div>
              {totals.bevScan.length === 0 ? (
                <p className="p-6 text-xs text-zinc-400">No scan water, drinks, or protein sales.</p>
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

          {/* TAB E: Cash for Walk-in, Member, Water & Drinks (Except Protein) */}
          {activeTab === 'cash-all-except-protein' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Members Cash ({totals.memberCash.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-400">
                    {formatPKR(totals.memberCashSum)}
                  </span>
                </div>
                {totals.memberCash.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No member cash payments.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.memberCash.map((p) => (
                      <div key={p.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{p.fullName}</span>
                        <span className="font-mono text-emerald-400">{formatPKR(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Walk-in Cash ({totals.walkInCash.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-400">
                    {formatPKR(totals.walkInCashSum)}
                  </span>
                </div>
                {totals.walkInCash.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No walk-in cash payments.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.walkInCash.map((w) => (
                      <div key={w.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{w.customerName}</span>
                        <span className="font-mono text-emerald-400">{formatPKR(w.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Water &amp; Drinks Cash ({totals.bevCashNoProtein.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-emerald-400">
                    {formatPKR(totals.bevCashNoProteinSum)}
                  </span>
                </div>
                {totals.bevCashNoProtein.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No water/drinks cash sales.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.bevCashNoProtein.map((b) => (
                      <div key={b.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">
                          [{b.category}] {b.itemName} × {b.quantity}
                        </span>
                        <span className="font-mono text-emerald-400">{formatPKR(b.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB F: Scan for Walk-in, Member, Water & Drinks (Except Protein) */}
          {activeTab === 'scan-all-except-protein' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Members Scan ({totals.memberScan.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-zinc-200">
                    {formatPKR(totals.memberScanSum)}
                  </span>
                </div>
                {totals.memberScan.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No member scan payments.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.memberScan.map((p) => (
                      <div key={p.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{p.fullName}</span>
                        <span className="font-mono text-zinc-200">{formatPKR(p.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Walk-in Scan ({totals.walkInScan.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-zinc-200">
                    {formatPKR(totals.walkInScanSum)}
                  </span>
                </div>
                {totals.walkInScan.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No walk-in scan payments.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.walkInScan.map((w) => (
                      <div key={w.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">{w.customerName}</span>
                        <span className="font-mono text-zinc-200">{formatPKR(w.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Water &amp; Drinks Scan ({totals.bevScanNoProtein.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-zinc-200">
                    {formatPKR(totals.bevScanNoProteinSum)}
                  </span>
                </div>
                {totals.bevScanNoProtein.length === 0 ? (
                  <p className="p-6 text-xs text-zinc-400">No water/drinks scan sales.</p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.bevScanNoProtein.map((b) => (
                      <div key={b.id} className="px-5 py-3 flex items-center justify-between text-xs">
                        <span className="font-medium text-white">
                          [{b.category}] {b.itemName} × {b.quantity}
                        </span>
                        <span className="font-mono text-zinc-200">{formatPKR(b.amount)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB G: Paid to Staff (Read-Only Summary — Add in Payments) */}
          {activeTab === 'paid-to-staff' && (
            <div className="space-y-4">
              <div className="gym-card rounded-xl px-5 py-3 text-xs text-zinc-400">
                To add or edit staff payouts, go to <strong className="text-white">Payments → Paid to Staff</strong>.
              </div>
              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Staff Payouts ({totals.staffPayments.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-red-400">
                    -{formatPKR(totals.staffPaidSum)}
                  </span>
                </div>
                {totals.staffPayments.length === 0 ? (
                  <p className="p-8 text-center text-xs text-zinc-400">
                    No staff payments recorded on {formatDisplayDate(effectiveFrom)}.
                  </p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.staffPayments.map((sp) => {
                      const editLocked = role === 'staff' && isOlderThan24Hours(sp.createdAt);
                      return (
                        <div
                          key={sp.id}
                          className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                        >
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="text-sm font-semibold text-white">{sp.staffName}</span>
                            <span className="inline-flex items-center gap-1 text-xs font-mono text-zinc-400">
                              <Phone className="w-3 h-3" />
                              {sp.phone}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="text-sm font-mono font-bold text-red-400">
                              {formatPKR(sp.amount)}
                            </span>
                            <button
                              type="button"
                              disabled={editLocked}
                              onClick={() => {
                                setEditingStaff(sp);
                                setStaffName(sp.staffName);
                                setStaffPhone(sp.phone);
                                setStaffAmount(String(sp.amount));
                              }}
                              title={editLocked ? 'Edit locked after 24 hours' : 'Edit'}
                              className="p-1.5 text-zinc-300 hover:text-white hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed rounded-lg transition-colors cursor-pointer"
                              aria-label="Edit staff payment"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {role === 'admin' && (
                              <button
                                type="button"
                                onClick={() => handleDeleteStaffPayment(sp.id)}
                                className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                                aria-label="Delete staff payment"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB H: Yesterday Paid to Staff (Editable by Admin) */}
          {activeTab === 'yesterday-staff-pay' && (
            <div className="space-y-4">
              {role === 'admin' && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const name = staffName.trim();
                    const phone = staffPhone.trim();
                    const amt = Math.max(0, Math.round((Number(staffAmount) || 0) * 100) / 100);
                    if (!name || !phone || amt <= 0) {
                      onNotify('error', 'Missing Fields', 'Enter staff name, phone, and amount.');
                      return;
                    }
                    setSavingStaff(true);
                    try {
                      if (editingStaff) {
                        await updateStaffPayment(editingStaff.id, {
                          staffName: name,
                          phone,
                          amount: amt,
                          paymentDate: editingStaff.paymentDate,
                        });
                        onNotify('success', 'Yesterday Staff Pay Updated', `${name} · ${formatPKR(amt)}`);
                        setEditingStaff(null);
                      } else {
                        await createStaffPayment({
                          staffName: name,
                          phone,
                          amount: amt,
                          paymentDate: yesterdayStr,
                        });
                        onNotify('success', 'Yesterday Staff Pay Added', `${name} · ${formatPKR(amt)}`);
                      }
                      setStaffName('');
                      setStaffPhone('');
                      setStaffAmount('');
                      loadGrandTotal();
                    } catch (err) {
                      onNotify('error', 'Save Failed', err instanceof Error ? err.message : String(err));
                    } finally {
                      setSavingStaff(false);
                    }
                  }}
                  className="gym-card rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-white font-display">
                      {editingStaff
                        ? `Edit Yesterday Paid to Staff · ${editingStaff.staffName}`
                        : `Add Yesterday Paid to Staff (${formatDisplayDate(yesterdayStr)})`}
                    </h3>
                    {editingStaff && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaff(null);
                          setStaffName('');
                          setStaffPhone('');
                          setStaffAmount('');
                        }}
                        className="text-xs text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                    <div className="md:col-span-4">
                      <label className="block text-xs text-zinc-300 mb-1">Staff Name *</label>
                      <input
                        type="text"
                        required
                        value={staffName}
                        onChange={(e) => setStaffName(e.target.value)}
                        placeholder="Staff name"
                        className="w-full px-3 py-2 text-sm bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs text-zinc-300 mb-1">Phone *</label>
                      <input
                        type="tel"
                        required
                        value={staffPhone}
                        onChange={(e) => setStaffPhone(e.target.value)}
                        placeholder="011-1235678"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
                      />
                    </div>
                    <div className="md:col-span-3">
                      <label className="block text-xs text-zinc-300 mb-1">Amount (RM) *</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={staffAmount}
                        onChange={(e) => setStaffAmount(e.target.value)}
                        placeholder="e.g. 20.50"
                        className="w-full px-3 py-2 text-sm font-mono bg-[#060B18] border border-blue-400/15 rounded-xl text-white"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <button
                        type="submit"
                        disabled={savingStaff}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2 bg-gradient-to-r from-blue-600 to-sky-500 text-white text-xs font-semibold rounded-xl cursor-pointer"
                      >
                        {savingStaff ? <Loader2 className="w-4 h-4 animate-spin" /> : editingStaff ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                        <span>{editingStaff ? 'Update' : 'Add'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              )}

              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Yesterday Paid to Staff — {formatDisplayDate(yesterdayStr)} ({yesterdayStaff.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-red-400">
                    -{formatPKR(totals.yesterdayStaffSum)}
                  </span>
                </div>
                {yesterdayStaff.length === 0 ? (
                  <p className="p-8 text-center text-xs text-zinc-400">
                    No staff payouts were recorded yesterday ({formatDisplayDate(yesterdayStr)}).
                  </p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {yesterdayStaff.map((sp) => (
                      <div
                        key={sp.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="text-sm font-semibold text-white">{sp.staffName}</span>
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-zinc-400">
                            <Phone className="w-3 h-3" />
                            {sp.phone}
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5">
                          <span className="text-sm font-mono font-bold text-red-400">
                            {formatPKR(sp.amount)}
                          </span>
                          {role === 'admin' && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingStaff(sp);
                                  setStaffName(sp.staffName);
                                  setStaffPhone(sp.phone);
                                  setStaffAmount(String(sp.amount));
                                }}
                                className="p-1.5 text-zinc-300 hover:text-white hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                                aria-label="Edit yesterday staff payment"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteStaffPayment(sp.id)}
                                className="p-1.5 text-red-400 hover:bg-red-500/15 rounded-lg transition-colors cursor-pointer"
                                aria-label="Delete yesterday staff payment"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB I: Expenses (Read-Only Summary — Add in Payments) */}
          {activeTab === 'expenses' && (
            <div className="space-y-4">
              <div className="gym-card rounded-xl px-5 py-3 text-xs text-zinc-400">
                To add or edit expenses, go to <strong className="text-white">Payments → Expenses</strong>.
              </div>
              <div className="gym-card rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-blue-400/15 flex items-center justify-between">
                  <span className="text-sm font-semibold text-white">
                    Expenses ({totals.expenses.length})
                  </span>
                  <span className="text-sm font-mono font-bold text-red-400">
                    {formatPKR(totals.expensesSum)}
                  </span>
                </div>
                {totals.expenses.length === 0 ? (
                  <p className="p-8 text-center text-xs text-zinc-400">
                    No expenses recorded on {formatDisplayDate(effectiveFrom)}.
                  </p>
                ) : (
                  <div className="divide-y divide-white/8">
                    {totals.expenses.map((ex) => (
                      <div
                        key={ex.id}
                        className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02]"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-white">{ex.description}</p>
                          <p className="text-xs font-mono text-zinc-400">
                            {formatDisplayDate(ex.expenseDate)}
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 shrink-0">
                          {ex.receiptDataUrl && (
                            <button
                              type="button"
                              onClick={() => setReceiptPreview(ex.receiptDataUrl!)}
                              className="text-xs font-semibold text-sky-300 hover:underline cursor-pointer"
                            >
                              View Receipt
                            </button>
                          )}
                          <span className="text-sm font-mono font-bold text-red-400">
                            {formatPKR(ex.amount)}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB J: Grand Total Today & Date Wise */}
          {activeTab === 'grand-total-summary' && (
            <div className="space-y-5">
              {/* Date Range Selector (Admin only) */}
              {role === 'admin' && (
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
                        className="px-3 py-1.5 text-xs font-mono bg-[#060B18] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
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
                        className="px-3 py-1.5 text-xs font-mono bg-[#060B18] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setFromDate(todayStr);
                      setToDate(todayStr);
                    }}
                    className="px-3.5 py-1.5 text-xs font-semibold bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white shadow-md shadow-blue-600/20 rounded-lg transition-colors cursor-pointer"
                  >
                    Today
                  </button>
                </div>
              )}

              {/* Breakdown Grid — Yesterday Paid to Staff FIRST (All boxes clickable for details popup) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div
                  className="gym-card rounded-2xl p-5 border border-orange-500/30 bg-orange-500/[0.04] flex items-start justify-between gap-3 cursor-pointer hover:border-orange-400/70 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: `Yesterday Paid to Staff (${formatDisplayDate(yesterdayStr)})`,
                      total: totals.yesterdayStaffSum,
                      rows: yesterdayStaff.map((s) => ({ label: s.staffName, sub: s.phone, amount: s.amount })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-orange-300 flex items-center gap-1.5">
                      <span>Yesterday Amount with Staff</span>
                      {role === 'admin' && <Pencil className="w-3 h-3 text-orange-300/80" />}
                    </p>
                    <p className="text-xl font-bold font-mono text-orange-300">
                      {formatPKR(totals.yesterdayStaffSum)}
                    </p>
                    <p className="text-[11px] text-zinc-400">
                      {yesterdayStaff.length} payouts · Click for details
                    </p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-300 flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border-l-2 border-l-emerald-400/70 flex items-start justify-between gap-3 cursor-pointer hover:border-emerald-400/60 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Members Cash',
                      total: totals.memberCashSum,
                      rows: totals.memberCash.map((p) => ({ label: p.fullName, sub: p.memberId + (p.note ? ` · ${p.note}` : ''), amount: p.amount, receiptDataUrl: p.receiptDataUrl })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-400">Members Cash</p>
                    <p className="text-xl font-bold font-mono text-white">
                      {formatPKR(totals.memberCashSum)}
                    </p>
                    <p className="text-[11px] text-zinc-500">{totals.memberCash.length} payments · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <Users className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border-l-2 border-l-sky-400/70 flex items-start justify-between gap-3 cursor-pointer hover:border-sky-400/60 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Members Scan',
                      total: totals.memberScanSum,
                      rows: totals.memberScan.map((p) => ({ label: p.fullName, sub: p.memberId, amount: p.amount, receiptDataUrl: p.receiptDataUrl })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-400">Members Scan</p>
                    <p className="text-xl font-bold font-mono text-white">
                      {formatPKR(totals.memberScanSum)}
                    </p>
                    <p className="text-[11px] text-zinc-500">{totals.memberScan.length} payments · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border-l-2 border-l-emerald-400/70 flex items-start justify-between gap-3 cursor-pointer hover:border-emerald-400/60 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Walk-in Cash',
                      total: totals.walkInCashSum,
                      rows: totals.walkInCash.map((w) => ({ label: w.customerName, sub: w.phone, amount: w.amount, receiptDataUrl: w.receiptDataUrl })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-400">Walk-in Cash</p>
                    <p className="text-xl font-bold font-mono text-white">
                      {formatPKR(totals.walkInCashSum)}
                    </p>
                    <p className="text-[11px] text-zinc-500">{totals.walkInCash.length} walk-ins · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                    <UserCheck className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border-l-2 border-l-sky-400/70 flex items-start justify-between gap-3 cursor-pointer hover:border-sky-400/60 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Walk-in Scan',
                      total: totals.walkInScanSum,
                      rows: totals.walkInScan.map((w) => ({ label: w.customerName, sub: w.phone, amount: w.amount, receiptDataUrl: w.receiptDataUrl })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-400">Walk-in Scan</p>
                    <p className="text-xl font-bold font-mono text-white">
                      {formatPKR(totals.walkInScanSum)}
                    </p>
                    <p className="text-[11px] text-zinc-500">{totals.walkInScan.length} walk-ins · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 text-sky-400 flex items-center justify-center shrink-0">
                    <QrCode className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border-l-2 border-l-amber-400/70 flex items-start justify-between gap-3 cursor-pointer hover:border-amber-400/60 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Drinks & Proteins Cash',
                      total: totals.bevCashSum,
                      rows: totals.bevCash.map((b) => ({ label: `${b.itemName} × ${b.quantity}`, sub: b.category, amount: b.amount, receiptDataUrl: b.receiptDataUrl })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-400">Drinks &amp; Proteins Cash</p>
                    <p className="text-xl font-bold font-mono text-white">
                      {formatPKR(totals.bevCashSum)}
                    </p>
                    <p className="text-[11px] text-zinc-500">{totals.bevCash.length} sales · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0">
                    <CupSoda className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border-l-2 border-l-violet-400/70 flex items-start justify-between gap-3 cursor-pointer hover:border-violet-400/60 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Drinks & Proteins Scan',
                      total: totals.bevScanSum,
                      rows: totals.bevScan.map((b) => ({ label: `${b.itemName} × ${b.quantity}`, sub: b.category, amount: b.amount, receiptDataUrl: b.receiptDataUrl })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-zinc-400">Drinks &amp; Proteins Scan</p>
                    <p className="text-xl font-bold font-mono text-white">
                      {formatPKR(totals.bevScanSum)}
                    </p>
                    <p className="text-[11px] text-zinc-500">{totals.bevScan.length} sales · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-violet-500/10 border border-violet-500/20 text-violet-400 flex items-center justify-center shrink-0">
                    <Droplets className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border border-emerald-500/30 bg-emerald-500/[0.04] flex items-start justify-between gap-3 cursor-pointer hover:border-emerald-400/70 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Total Cash Collected',
                      total: totals.totalCashAll,
                      rows: [
                        ...totals.memberCash.map((p) => ({ label: p.fullName, sub: `Member Cash · ${p.memberId}`, amount: p.amount, receiptDataUrl: p.receiptDataUrl })),
                        ...totals.walkInCash.map((w) => ({ label: w.customerName, sub: `Walk-in Cash · ${w.phone}`, amount: w.amount, receiptDataUrl: w.receiptDataUrl })),
                        ...totals.bevCash.map((b) => ({ label: `${b.itemName} × ${b.quantity}`, sub: `${b.category} Cash`, amount: b.amount, receiptDataUrl: b.receiptDataUrl })),
                      ],
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-emerald-300">Total Cash Collected</p>
                    <p className="text-xl font-bold font-mono text-emerald-400">
                      {formatPKR(totals.totalCashAll)}
                    </p>
                    <p className="text-[11px] text-zinc-400">All Cash sources · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center shrink-0">
                    <Banknote className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border border-sky-500/30 bg-sky-500/[0.04] flex items-start justify-between gap-3 cursor-pointer hover:border-sky-400/70 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Total Scan Collected',
                      total: totals.totalScanAll,
                      rows: [
                        ...totals.memberScan.map((p) => ({ label: p.fullName, sub: `Member Scan · ${p.memberId}`, amount: p.amount, receiptDataUrl: p.receiptDataUrl })),
                        ...totals.walkInScan.map((w) => ({ label: w.customerName, sub: `Walk-in Scan · ${w.phone}`, amount: w.amount, receiptDataUrl: w.receiptDataUrl })),
                        ...totals.bevScan.map((b) => ({ label: `${b.itemName} × ${b.quantity}`, sub: `${b.category} Scan`, amount: b.amount, receiptDataUrl: b.receiptDataUrl })),
                      ],
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-sky-300">Total Scan Collected</p>
                    <p className="text-xl font-bold font-mono text-sky-300">
                      {formatPKR(totals.totalScanAll)}
                    </p>
                    <p className="text-[11px] text-zinc-400">All Scan sources · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border border-red-500/30 bg-red-500/[0.04] flex items-start justify-between gap-3 cursor-pointer hover:border-red-400/70 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Paid to Staff (Today)',
                      total: totals.staffPaidSum,
                      rows: totals.staffPayments.map((s) => ({ label: s.staffName, sub: s.phone, amount: s.amount })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-red-300">Amount with Staff</p>
                    <p className="text-xl font-bold font-mono text-red-400">
                      {formatPKR(totals.staffPaidSum)}
                    </p>
                    <p className="text-[11px] text-zinc-400">{totals.staffPayments.length} entries · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-red-500/15 border border-red-500/30 text-red-300 flex items-center justify-center shrink-0">
                    <UserMinus className="w-4 h-4" />
                  </div>
                </div>

                <div
                  className="gym-card rounded-2xl p-5 border border-rose-500/30 bg-rose-500/[0.04] flex items-start justify-between gap-3 cursor-pointer hover:border-rose-400/70 transition-colors"
                  onClick={() =>
                    setDetailPopup({
                      title: 'Expenses',
                      total: totals.expensesSum,
                      rows: totals.expenses.map((e) => ({ label: e.description, sub: formatDisplayDate(e.expenseDate), amount: e.amount, receiptDataUrl: e.receiptDataUrl })),
                    })
                  }
                >
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-rose-300">Expenses</p>
                    <p className="text-xl font-bold font-mono text-rose-400">
                      {formatPKR(totals.expensesSum)}
                    </p>
                    <p className="text-[11px] text-zinc-400">{totals.expenses.length} expenses · Tap to view</p>
                  </div>
                  <div className="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 flex items-center justify-center shrink-0">
                    <Receipt className="w-4 h-4" />
                  </div>
                </div>
              </div>

              {/* Overall Grand Total Banner (Combined adds Yesterday Paid to Staff to Cash ONLY here) */}
              <div className="gym-card rounded-xl p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-zinc-400">
                      Combined Grand Total ({formatDisplayDate(effectiveFrom)} –{' '}
                      {formatDisplayDate(effectiveTo)})
                    </p>
                    <p className="text-3xl font-bold font-mono text-white mt-1">
                      {formatPKR(totals.combinedGrandTotalWithYesterday)}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      Includes Yesterday Amount with Staff (+{formatPKR(totals.yesterdayStaffSum)}) in Cash
                    </p>
                  </div>
                  <div className="flex flex-col sm:items-end gap-2">
                    <div className="text-xs font-mono text-zinc-300 space-y-1">
                      <div>Cash: {formatPKR(totals.combinedCashWithYesterday)}</div>
                      <div>Scan: {formatPKR(totals.totalScanAll)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await submitSharwanRequest({
                            date: effectiveFrom,
                            amount: totals.combinedCashWithYesterday,
                            requestedBy: role,
                          });
                          onNotify(
                            'success',
                            'Request Sent to Sharwan',
                            `Sent ${formatPKR(totals.combinedCashWithYesterday)} to Sharwan Portal for approval before midnight.`
                          );
                        } catch (err) {
                          onNotify('error', 'Request Failed', err instanceof Error ? err.message : String(err));
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-lg cursor-pointer shadow-md shadow-blue-600/25"
                    >
                      <span>Send Cash Request to Sharwan</span>
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-blue-400/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-wider text-zinc-400">
                      After Paid to Staff &amp; Expenses
                    </p>
                    <p className="text-2xl font-bold font-mono text-emerald-400 mt-1">
                      {formatPKR(totals.afterPaidToStaff)}
                    </p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      Cash ({formatPKR(totals.combinedCashWithYesterday)} − {formatPKR(totals.staffPaidSum)} Staff − {formatPKR(totals.expensesSum)} Expenses) + Scan ({formatPKR(totals.totalScanAll)})
                    </p>
                  </div>
                  <div className="text-xs font-mono text-zinc-300 space-y-1">
                    <div>Cash: {formatPKR(totals.cashAfterDeductions)}</div>
                    <div>Scan: {formatPKR(totals.totalScanAll)}</div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Breakdown Detail Popup Modal */}
      {detailPopup && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setDetailPopup(null)}
        >
          <div
            className="w-full max-w-lg max-h-[85vh] flex flex-col gym-card rounded-2xl p-5 sm:p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-white font-display">{detailPopup.title}</h3>
                <p className="text-xs font-mono text-emerald-400 mt-0.5">
                  Total: {formatPKR(detailPopup.total)} ({detailPopup.rows.length} entries)
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDetailPopup(null)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
                aria-label="Close popup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto rounded-xl border border-blue-400/15 bg-[#060B18] divide-y divide-white/8 min-h-[120px]">
              {detailPopup.rows.length === 0 ? (
                <p className="p-8 text-center text-xs text-zinc-400">No entries recorded.</p>
              ) : (
                detailPopup.rows.map((r, i) => (
                  <div key={i} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">{r.label}</p>
                      {r.sub && <p className="text-[11px] font-mono text-zinc-400">{r.sub}</p>}
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      {r.receiptDataUrl && (
                        <button
                          type="button"
                          onClick={() => setReceiptPreview(r.receiptDataUrl!)}
                          className="text-xs font-semibold text-sky-300 hover:underline cursor-pointer"
                        >
                          View Receipt
                        </button>
                      )}
                      <span className="text-sm font-mono font-bold text-emerald-400">
                        {formatPKR(r.amount)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => setDetailPopup(null)}
              className="w-full py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-xl cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Receipt Preview Lightbox */}
      {receiptPreview && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/90 p-4"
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
            alt="Payment Receipt"
            className="max-w-full max-h-[85vh] rounded-xl border border-blue-400/30"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
