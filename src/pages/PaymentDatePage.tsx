import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  Phone,
  Search,
  Wallet,
} from 'lucide-react';
import {
  addDaysToDateStr,
  formatDisplayDate,
  formatPKR,
  getDaysUntil,
  getTodayStr,
} from '../lib/dateUtils';
import { subscribeAllMemberPayments } from '../services/gymService';
import { Member, MemberPayment, PaymentDateTab } from '../types/gym';

interface PaymentDatePageProps {
  activeTab: PaymentDateTab;
  onTabChange: (tab: PaymentDateTab) => void;
  members: Member[];
  onGoToPayments: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

function formatWhatsAppPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0') && digits.length === 11) {
    return `92${digits.slice(1)}`;
  }
  return digits;
}

function buildWhatsAppUrl(
  member: Member,
  kind: 'tomorrow' | 'today' | 'past-due' | 'unpaid'
): string {
  const phone = formatWhatsAppPhone(member.phone);
  const feeText = formatPKR(member.monthlyFee);
  const dateText = formatDisplayDate(member.renewalDate);

  let message = '';
  if (kind === 'tomorrow') {
    message = `Hello ${member.fullName}, this is a reminder from Tough Gym Fitness: Tomorrow (${dateText}) is the last date for your gym membership renewal. Please pay your monthly fee (${feeText}) on time, otherwise your membership will expire tomorrow. Thank you!`;
  } else if (kind === 'today') {
    message = `Hello ${member.fullName}, this is a reminder from Tough Gym Fitness: Today (${dateText}) is the last date for your gym membership renewal. Please pay your monthly fee (${feeText}) today to keep your membership active. Thank you!`;
  } else if (kind === 'past-due') {
    message = `Hello ${member.fullName}, this is a message from Tough Gym Fitness: Your gym membership fee (${feeText}) has been due/expired since ${dateText}. Please pay your monthly fee as soon as possible. Thank you!`;
  } else {
    message = `Hello ${member.fullName}, this is a reminder from Tough Gym Fitness: Your monthly gym membership fee (${feeText}) is currently unpaid (Renewal Date: ${dateText}). Please pay your fee at your earliest convenience. Thank you!`;
  }

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

export function PaymentDatePage({
  activeTab,
  onTabChange,
  members,
  onGoToPayments,
  onNotify,
}: PaymentDatePageProps) {
  const todayStr = getTodayStr();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);
  const currentMonthKey = todayStr.slice(0, 7);

  const [allPayments, setAllPayments] = useState<MemberPayment[]>([]);
  const [loadingPayments, setLoadingPayments] = useState<boolean>(true);
  const [search, setSearch] = useState<string>('');

  useEffect(() => {
    setLoadingPayments(true);
    const unsub = subscribeAllMemberPayments(
      (items) => {
        setAllPayments(items);
        setLoadingPayments(false);
      },
      (err) => {
        setLoadingPayments(false);
        onNotify('error', 'Failed to load payments', err.message);
      }
    );
    return () => unsub();
  }, [onNotify]);

  // Map latest payment per member (and whether they paid in current month or have renewalDate > todayStr)
  const latestPaymentByMember = useMemo(() => {
    const map = new Map<string, MemberPayment>();
    allPayments.forEach((p) => {
      if (!map.has(p.memberId)) {
        map.set(p.memberId, p);
      }
    });
    return map;
  }, [allPayments]);

  const paidThisMonthSet = useMemo(() => {
    const s = new Set<string>();
    allPayments.forEach((p) => {
      if (p.paymentDate.startsWith(currentMonthKey)) {
        s.add(p.memberId);
      }
    });
    return s;
  }, [allPayments, currentMonthKey]);

  const categorized = useMemo(() => {
    const activePool = members.filter((m) => m.status !== 'Inactive');

    const tomorrow = activePool.filter((m) => m.renewalDate === tomorrowStr);
    const today = activePool.filter((m) => m.renewalDate === todayStr);
    const pastDue = activePool
      .filter((m) => m.renewalDate < todayStr)
      .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));

    const alreadyPaid = members.filter((m) => paidThisMonthSet.has(m.memberId));
    const unpaid = activePool.filter((m) => !paidThisMonthSet.has(m.memberId));

    return { tomorrow, today, pastDue, alreadyPaid, unpaid };
  }, [members, tomorrowStr, todayStr, paidThisMonthSet]);

  const activeList = useMemo(() => {
    const base =
      activeTab === 'tomorrow'
        ? categorized.tomorrow
        : activeTab === 'today'
          ? categorized.today
          : activeTab === 'past-due'
            ? categorized.pastDue
            : activeTab === 'already-paid'
              ? categorized.alreadyPaid
              : categorized.unpaid;

    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.memberId.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
    );
  }, [activeTab, categorized, search]);

  const tabs: {
    id: PaymentDateTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count: number;
  }[] = [
    {
      id: 'tomorrow',
      label: 'Pay Tomorrow',
      icon: Clock,
      count: categorized.tomorrow.length,
    },
    {
      id: 'today',
      label: 'Pay Today',
      icon: CalendarClock,
      count: categorized.today.length,
    },
    {
      id: 'past-due',
      label: 'Due Already (Past)',
      icon: AlertCircle,
      count: categorized.pastDue.length,
    },
    {
      id: 'already-paid',
      label: 'Already Paid',
      icon: CheckCircle2,
      count: categorized.alreadyPaid.length,
    },
    {
      id: 'unpaid',
      label: 'Unpaid',
      icon: Wallet,
      count: categorized.unpaid.length,
    },
  ];

  const getBadgeLabel = (member: Member) => {
    if (activeTab === 'tomorrow') return 'Due Tomorrow';
    if (activeTab === 'today') return 'Due Today';
    if (activeTab === 'past-due') {
      const overdue = Math.abs(getDaysUntil(member.renewalDate, todayStr));
      return `${overdue}d Overdue`;
    }
    if (activeTab === 'already-paid') return 'Paid';
    return 'Unpaid';
  };

  const whatsappKind: 'tomorrow' | 'today' | 'past-due' | 'unpaid' =
    activeTab === 'tomorrow'
      ? 'tomorrow'
      : activeTab === 'today'
        ? 'today'
        : activeTab === 'past-due'
          ? 'past-due'
          : 'unpaid';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            Payment Date &amp; WhatsApp Reminders
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Track Tomorrow, Today, Past Due, Paid, and Unpaid members with one-click Tough Gym Fitness WhatsApp reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToPayments}
          className="inline-flex items-center gap-2 px-4 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Wallet className="w-4 h-4" />
          <span>Record Payment</span>
        </button>
      </div>

      {/* 5 Tabs */}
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
              <span
                className={`px-1.5 py-0.5 text-xs font-mono rounded ${
                  active ? 'bg-black/15 text-zinc-950' : 'bg-white/10 text-zinc-300'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search member by name, ID, or phone..."
          className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#161920] border border-white/10 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-zinc-400"
        />
      </div>

      {/* Member List */}
      <div className="gym-card rounded-xl overflow-hidden">
        {loadingPayments && (activeTab === 'already-paid' || activeTab === 'unpaid') ? (
          <div className="p-10 flex items-center justify-center gap-2 text-sm text-zinc-400">
            <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
            <span>Syncing membership payments...</span>
          </div>
        ) : activeList.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <CalendarClock className="w-10 h-10 text-zinc-600 mx-auto" />
            <p className="text-sm font-medium text-white">No members in this filter</p>
            <p className="text-xs text-zinc-400">
              Switch tabs or adjust your search query.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/8">
            {activeList.map((member) => {
              const latestPay = latestPaymentByMember.get(member.memberId);
              const badge = getBadgeLabel(member);
              const waUrl = buildWhatsAppUrl(member, whatsappKind);

              return (
                <div
                  key={member.memberId}
                  className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-white/[0.02]"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded">
                        {member.memberId}
                      </span>
                      <span className="text-sm font-bold text-white">
                        {member.fullName}
                      </span>
                      <span className="px-2 py-0.5 text-[11px] font-medium rounded bg-white/10 text-zinc-200">
                        {badge}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1 font-mono text-zinc-300">
                        <Phone className="w-3 h-3 text-zinc-500" />
                        {member.phone}
                      </span>
                      <span>
                        Fee:{' '}
                        <span className="text-emerald-400 font-mono font-semibold">
                          {formatPKR(member.monthlyFee)}
                        </span>
                      </span>
                      <span>
                        Renewal Date:{' '}
                        <span className="text-zinc-200 font-mono">
                          {formatDisplayDate(member.renewalDate)}
                        </span>
                      </span>
                      {activeTab === 'already-paid' && latestPay && (
                        <span>
                          Paid:{' '}
                          <span className="text-emerald-400 font-mono">
                            {formatPKR(latestPay.amount)} ({latestPay.paymentMethod}) on{' '}
                            {formatDisplayDate(latestPay.paymentDate)}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {activeTab !== 'already-paid' && (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 rounded-lg transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp ({member.phone})</span>
                      </a>
                    )}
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
