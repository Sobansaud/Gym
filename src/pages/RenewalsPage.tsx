import { useMemo, useState } from 'react';
import { CalendarPlus, Check, Loader2, RefreshCw, X } from 'lucide-react';
import {
  addMonthsToDateStr,
  computeEffectiveStatus,
  formatDisplayDate,
  formatPKR,
  getDaysUntil,
  getTodayStr,
  isExpiringSoon,
} from '../lib/dateUtils';
import { renewMembership } from '../services/gymService';
import { Member, WalkInPaymentMethod } from '../types/gym';
import { StatusLabel } from '../components/StatusLabel';

interface RenewalsPageProps {
  members: Member[];
  expiringSoonDays: number;
  onOpenProfile: (memberId: string) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function RenewalsPage({
  members,
  expiringSoonDays,
  onOpenProfile,
  onNotify,
}: RenewalsPageProps) {
  const [filterTab, setFilterTab] = useState<'attention' | 'expiring' | 'expired' | 'all'>('attention');
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [newRenewalDate, setNewRenewalDate] = useState<string>('');
  const [newMonthlyFee, setNewMonthlyFee] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<WalkInPaymentMethod>('Cash');
  const [saving, setSaving] = useState<boolean>(false);

  const todayStr = getTodayStr();

  const categorized = useMemo(() => {
    const expired: Member[] = [];
    const expiringSoon: Member[] = [];
    const activeOk: Member[] = [];

    members.forEach((m) => {
      const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
      if (eff === 'Inactive') return;
      if (eff === 'Expired') {
        expired.push(m);
      } else if (isExpiringSoon(m.renewalDate, eff, expiringSoonDays, todayStr)) {
        expiringSoon.push(m);
      } else {
        activeOk.push(m);
      }
    });

    expired.sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
    expiringSoon.sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
    activeOk.sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));

    return { expired, expiringSoon, activeOk };
  }, [members, expiringSoonDays, todayStr]);

  const displayedMembers = useMemo(() => {
    if (filterTab === 'expiring') return categorized.expiringSoon;
    if (filterTab === 'expired') return categorized.expired;
    if (filterTab === 'attention') return [...categorized.expired, ...categorized.expiringSoon];
    return [...categorized.expired, ...categorized.expiringSoon, ...categorized.activeOk];
  }, [filterTab, categorized]);

  const openRenewModal = (member: Member) => {
    const baseDate = member.renewalDate >= todayStr ? member.renewalDate : todayStr;
    setEditingMember(member);
    setNewRenewalDate(addMonthsToDateStr(baseDate, 1));
    setNewMonthlyFee(String(member.monthlyFee));
    setPaymentMethod('Cash');
  };

  const applyPresetMonths = (months: number) => {
    if (!editingMember) return;
    const baseDate = editingMember.renewalDate >= todayStr ? editingMember.renewalDate : todayStr;
    setNewRenewalDate(addMonthsToDateStr(baseDate, months));
  };

  const handleConfirmRenewal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    setSaving(true);
    try {
      await renewMembership(
        editingMember.memberId,
        newRenewalDate,
        Number(newMonthlyFee),
        paymentMethod
      );
      onNotify(
        'success',
        'Membership Renewed',
        `${editingMember.fullName}'s renewal updated to ${formatDisplayDate(newRenewalDate)}. Attendance history preserved.`
      );
      setEditingMember(null);
    } catch (err) {
      onNotify('error', 'Renewal Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-white font-display tracking-tight">
          Membership Renewal Management
        </h2>
        <p className="text-sm text-slate-400 mt-0.5">
          Track expiring memberships within {expiringSoonDays} days, renew expired plans, and update
          monthly RM fees without altering attendance history.
        </p>
      </div>

      {/* Summary Counts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-[#0F172A] border border-amber-500/30 rounded-xl p-4">
          <p className="text-xs text-amber-300">Expiring Within {expiringSoonDays} Days</p>
          <p className="text-2xl font-bold text-amber-400 font-mono tabular-nums mt-1">
            {categorized.expiringSoon.length}
          </p>
        </div>
        <div className="bg-[#0F172A] border border-red-500/30 rounded-xl p-4">
          <p className="text-xs text-red-300">Expired Memberships</p>
          <p className="text-2xl font-bold text-red-400 font-mono tabular-nums mt-1">
            {categorized.expired.length}
          </p>
        </div>
        <div className="bg-[#0F172A] border border-blue-400/15 rounded-xl p-4">
          <p className="text-xs text-slate-400">Active Beyond {expiringSoonDays} Days</p>
          <p className="text-2xl font-bold text-emerald-400 font-mono tabular-nums mt-1">
            {categorized.activeOk.length}
          </p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'attention', label: 'Needs Attention (Expired + Soon)' },
            { id: 'expiring', label: `Expiring in ${expiringSoonDays} Days` },
            { id: 'expired', label: 'Expired Only' },
            { id: 'all', label: 'All Memberships' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterTab(tab.id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              filterTab === tab.id
                ? 'bg-cyan-500 text-white'
                : 'bg-[#0F172A] text-slate-400 hover:text-slate-100 border border-blue-400/15'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Renewal List */}
      {displayedMembers.length === 0 ? (
        <div className="bg-[#0F172A] border border-blue-400/15 rounded-xl p-12 text-center space-y-2">
          <RefreshCw className="w-8 h-8 text-gray-600 mx-auto" />
          <p className="text-sm text-slate-400">No memberships found in this renewal category.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {displayedMembers.map((member) => {
            const eff = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
            const daysLeft = getDaysUntil(member.renewalDate, todayStr);
            const expSoon = isExpiringSoon(member.renewalDate, eff, expiringSoonDays, todayStr);

            const highlightBorder =
              eff === 'Expired'
                ? 'border-red-500/35 bg-red-500/[0.03]'
                : expSoon
                  ? 'border-amber-500/40 bg-amber-500/[0.04]'
                  : 'border-blue-400/15 bg-[#0F172A]';

            return (
              <div
                key={member.memberId}
                className={`border rounded-xl p-5 flex flex-col justify-between gap-4 ${highlightBorder}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onOpenProfile(member.memberId)}
                      className="text-base font-semibold text-white hover:text-cyan-400 text-left cursor-pointer transition-colors"
                    >
                      {member.fullName}
                    </button>
                    <p className="text-xs font-mono text-slate-400 mt-0.5">
                      {member.memberId} · {member.phone}
                    </p>
                  </div>
                  <StatusLabel status={eff} expiringSoon={expSoon} daysLeft={daysLeft} />
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-white/8">
                  <div>
                    <span className="text-slate-400 block">Current Monthly Fee</span>
                    <span className="text-sm font-mono tabular-nums font-semibold text-white mt-0.5 block">
                      {formatPKR(member.monthlyFee)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Renewal Date</span>
                    <span className="text-sm font-mono tabular-nums text-slate-200 mt-0.5 block">
                      {formatDisplayDate(member.renewalDate)}
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => onOpenProfile(member.memberId)}
                    className="text-xs font-medium text-slate-400 hover:text-white cursor-pointer"
                  >
                    Open Profile & Attendance
                  </button>
                  <button
                    type="button"
                    onClick={() => openRenewModal(member)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-cyan-500 hover:bg-cyan-600 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <CalendarPlus className="w-3.5 h-3.5" />
                    <span>Renew & Update Fee</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Renewal Update Modal */}
      {editingMember && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmRenewal}
            className="w-full max-w-md bg-[#0F172A] border border-blue-400/15 rounded-xl p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold text-white font-display">
                  Renew Membership
                </h3>
                <p className="text-xs text-slate-400">
                  {editingMember.fullName} ({editingMember.memberId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="p-1.5 text-slate-400 hover:text-white rounded-md cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <span className="block text-xs text-slate-400 mb-1.5">Quick Extend</span>
                <div className="flex items-center gap-2">
                  {[1, 3, 6].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => applyPresetMonths(m)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1E293B] hover:bg-[#273549] border border-blue-400/15 rounded-lg cursor-pointer"
                    >
                      +{m} {m === 1 ? 'Month' : 'Months'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="renew-date" className="block text-xs font-medium text-slate-300 mb-1.5">
                  New Renewal Date *
                </label>
                <input
                  id="renew-date"
                  type="date"
                  required
                  value={newRenewalDate}
                  onChange={(e) => setNewRenewalDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="renew-fee" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Monthly Fee (RM) *
                </label>
                <input
                  id="renew-fee"
                  type="number"
                  required
                  min={0}
                  max={500000}
                  value={newMonthlyFee}
                  onChange={(e) => setNewMonthlyFee(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label htmlFor="renew-method" className="block text-xs font-medium text-slate-300 mb-1.5">
                  Payment Method *
                </label>
                <select
                  id="renew-method"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as WalkInPaymentMethod)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="Cash">Cash</option>
                  <option value="Scan">Scan</option>
                </select>
              </div>

              <p className="text-xs text-slate-400 bg-[#090F1D] border border-white/8 rounded-lg p-3">
                Membership status will automatically become{' '}
                <span className="font-semibold text-white">
                  {newRenewalDate < todayStr ? 'Expired' : 'Active'}
                </span>
                . Existing attendance history is never deleted.
              </p>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingMember(null)}
                className="px-4 py-2 text-sm font-medium text-slate-300 bg-[#1E293B] border border-blue-400/15 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-cyan-500 hover:bg-cyan-600 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>Save Renewal</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
