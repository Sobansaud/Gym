import { CalendarCheck, CalendarClock, Coins, Database, Dumbbell, LogOut, UserPlus, Users, Wallet, X } from 'lucide-react';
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
  ];

  const isSelected = (id: NavSection) => {
    if (id === 'members-directory' && activeNav === 'member-profile') {
      return true;
    }
    return activeNav === id;
  };

  const content = (
    <div className="flex flex-col h-full w-68 bg-[#12141A] border-r border-white/10">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-zinc-100 text-zinc-950 flex items-center justify-center shrink-0">
            <Dumbbell className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <span className="block font-display font-bold text-sm text-white truncate">
              {gymName || 'Tough Gym Fitness'}
            </span>
            <span className="block text-[11px] font-mono uppercase text-zinc-400">
              {role === 'admin' ? 'Admin Dashboard' : 'Staff Dashboard'}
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
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-white/10 text-white'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-zinc-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span className="px-1.5 py-0.5 text-xs font-mono tabular-nums rounded bg-white/10 text-zinc-300 ml-2 shrink-0">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer / Database Status & Switch Portal */}
      <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
        <div className="px-3 py-2 rounded-lg bg-[#181B22] border border-white/8 flex items-center gap-2.5">
          <Database className="w-4 h-4 text-zinc-400 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-200 truncate">PostgreSQL</p>
            <p className="text-[11px] font-mono text-zinc-400 truncate">db: gym</p>
          </div>
        </div>

        <button
          type="button"
          onClick={onExitPortal}
          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{role === 'admin' ? 'Logout Admin' : 'Switch Dashboard'}</span>
        </button>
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
