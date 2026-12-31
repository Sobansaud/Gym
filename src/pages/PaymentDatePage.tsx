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
  isWhatsAppOnCooldown,
} from '../lib/dateUtils';
import { subscribeAllMemberPayments } from '../services/gymService';
import { Member, MemberPayment, PaymentDateTab } from '../types/gym';
import {
  ReminderContext,
  WhatsAppReminderModal,
} from '../components/WhatsAppReminderModal';

interface PaymentDatePageProps {
  activeTab: PaymentDateTab;
  onTabChange: (tab: PaymentDateTab) => void;
  members: Member[];
  onGoToPayments: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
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
  const [waTarget, setWaTarget] = useState<Member | null>(null);
  const [, setWaTick] = useState(0);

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
    const activePool = members.filter((m) => m.status !== 'Expired');

    const tomorrow = activePool.filter((m) => m.renewalDate === tomorrowStr);
    const today = activePool.filter((m) => m.renewalDate === todayStr);
    // Due Already: maximum 5 days past due (do not show 1-month-old expired members)
    const pastDue = activePool
      .filter((m) => {
        const days = getDaysUntil(m.renewalDate, todayStr);
        return days < 0 && days >= -5;
      })
      .sort((a, b) => b.renewalDate.localeCompare(a.renewalDate));

    const alreadyPaid = members.filter((m) => paidThisMonthSet.has(m.memberId));
    // Unpaid: only show members whose renewal date is within 30 days (not 2-3 months out)
    const unpaid = activePool.filter((m) => {
      if (paidThisMonthSet.has(m.memberId)) return false;
      const days = getDaysUntil(m.renewalDate, todayStr);
      return days <= 30;
    });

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

  const whatsappKind: ReminderContext =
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
            Membership Date &amp; WhatsApp Reminders
          </h2>
          <p className="text-sm text-zinc-400 mt-0.5">
            Track Tomorrow, Today, Past Due, Paid, and Unpaid members with multi-language WhatsApp reminders.
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToPayments}
          className="inline-flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white shadow-md shadow-blue-600/20 text-xs font-semibold rounded-lg transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Wallet className="w-4 h-4" />
          <span>Record Payment</span>
        </button>
      </div>

      {/* 5 Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-blue-400/15 pb-3">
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
                  ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25'
                  : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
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
          className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-400/15 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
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
              const onCooldown = isWhatsAppOnCooldown(member.memberId);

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
                      <button
                        type="button"
                        disabled={onCooldown}
                        onClick={() => setWaTarget(member)}
                        title={onCooldown ? 'Already sent within last 24 hours' : 'Send WhatsApp reminder'}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>
                          {onCooldown ? `Sent (24h) · ${member.phone}` : `WhatsApp (${member.phone})`}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <WhatsAppReminderModal
        member={waTarget}
        context={whatsappKind}
        onClose={() => setWaTarget(null)}
        onSent={() => setWaTick((t) => t + 1)}
      />
    </div>
  );
}
