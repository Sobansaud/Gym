import { CalendarCheck, CalendarClock, Coins, Database, History, LogOut, Package, UserPlus, Users, Wallet, X } from 'lucide-react';
import { NavSection, UserRole } from '../types/gym';

interface SidebarProps {
  role: UserRole;
  activeNav: NavSection;
  gymName: string;
  totalMembersCount: number;
  expiredCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (section: NavSection) => void;
  onExitPortal: () => void;
}

export function Sidebar({
  role,
  activeNav,
  gymName,
  totalMembersCount,
  expiredCount,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onExitPortal,
}: SidebarProps) {
  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'members-hub',
      label: 'Add/Edit Members',
      icon: UserPlus,
    },
    {
      id: 'members-directory',
      label: 'Members',
      icon: Users,
      badge: expiredCount > 0 ? expiredCount : totalMembersCount,
    },
    {
      id: 'attendance-section',
      label: 'Attendance',
      icon: CalendarCheck,
    },
    {
      id: 'payments-section',
      label: 'Payments',
      icon: Wallet,
    },
    {
      id: 'payment-date-section',
      label: 'Membership Date',
      icon: CalendarClock,
    },
    {
      id: 'grand-total-section',
      label: 'Grand Total',
      icon: Coins,
    },
    {
      id: 'stock-section',
      label: 'Stock',
      icon: Package,
    },
    ...(role === 'admin'
      ? [
          {
            id: 'changes-today-section' as NavSection,
            label: 'Changes Made Today',
            icon: History,
          },
        ]
      : []),
  ];

  const isSelected = (id: NavSection) => {
    if (id === 'members-directory' && activeNav === 'member-profile') {
      return true;
    }
    return activeNav === id;
  };

  const content = (
    <div className="flex flex-col h-full w-68 bg-gradient-to-b from-[#0A1124] to-[#060B18] border-r border-blue-400/15">
      {/* Brand */}
      <div className="flex items-center justify-between px-4 h-16 border-b border-blue-400/15 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <img
            src="/logo.jpg"
            alt="Tough Gym Fitness Logo"
            className="w-10 h-10 rounded-xl object-cover border border-blue-400/40 shadow-md shadow-blue-600/25 shrink-0"
          />
          <div className="min-w-0">
            <span className="block font-display font-bold text-sm text-white truncate tracking-tight">
              {gymName || 'Tough Gym Fitness'}
            </span>
            <span className="block text-[10px] font-mono uppercase tracking-wider text-blue-300/80">
              {role === 'admin' ? 'Admin Portal' : 'Staff Portal'}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-zinc-400 hover:text-white rounded-md cursor-pointer"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isSelected(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer border ${
                active
                  ? 'bg-gradient-to-r from-blue-600/30 to-sky-500/10 border-blue-400/40 text-white shadow-sm'
                  : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-blue-500/10'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-300' : 'text-slate-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="px-1.5 py-0.5 text-xs font-mono tabular-nums rounded bg-blue-500/20 text-blue-200 ml-2 shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        <div className="pt-3 mt-3 border-t border-blue-400/15">
          <button
            type="button"
            onClick={() => {
              onCloseMobile();
              onExitPortal();
            }}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-3 rounded-xl text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-md shadow-blue-600/25 transition-all cursor-pointer"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{role === 'admin' ? 'Logout Admin' : 'Switch Dashboard'}</span>
          </button>
        </div>
      </nav>

      {/* Footer / Database Status */}
      <div className="p-3 border-t border-blue-400/15 shrink-0">
        <div className="px-3 py-2 rounded-lg bg-[#0D162C] border border-blue-400/15 flex items-center gap-2.5">
          <Database className="w-4 h-4 text-sky-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-200 truncate">PostgreSQL Live</p>
            <p className="text-[11px] font-mono text-sky-300/80 truncate">db: gym</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0">{content}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 h-full">{content}</aside>
        </div>
      )}
    </>
  );
}
