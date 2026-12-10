import {
  LayoutDashboard,
  UserPlus,
  Users,
  CalendarCheck,
  RefreshCw,
  Settings,
  LogOut,
  Dumbbell,
  X,
} from 'lucide-react';
import { NavSection } from '../types/gym';

interface SidebarProps {
  activeNav: NavSection;
  gymName: string;
  adminEmail: string;
  expiringCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onNavigate: (section: NavSection) => void;
  onLogout: () => void;
}

export function Sidebar({
  activeNav,
  gymName,
  adminEmail,
  expiringCount,
  mobileOpen,
  onCloseMobile,
  onNavigate,
  onLogout,
}: SidebarProps) {
  const navItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'add-member', label: 'Add Member', icon: UserPlus },
    { id: 'members', label: 'View Members', icon: Users },
    { id: 'attendance', label: 'Attendance', icon: CalendarCheck },
    { id: 'renewals', label: 'Renewals', icon: RefreshCw, count: expiringCount },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const isSelected = (id: NavSection) => {
    if (id === 'members' && activeNav === 'member-profile') return true;
    return activeNav === id;
  };

  const content = (
    <div className="flex flex-col h-full w-64 bg-[#101216] border-r border-white/10">
      {/* Brand */}
      <div className="flex items-center justify-between px-5 h-16 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-orange-500 flex items-center justify-center text-white shrink-0">
            <Dumbbell className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-base text-white truncate">
            {gymName || 'IronPulse Gym'}
          </span>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 text-gray-400 hover:text-white rounded-md cursor-pointer"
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
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-orange-500/15 text-orange-400'
                  : 'text-gray-400 hover:text-gray-100 hover:bg-white/5'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-orange-400' : 'text-gray-500'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="text-xs font-mono tabular-nums text-amber-400 ml-2 shrink-0">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Footer / Logout */}
      <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
        <div className="px-3 py-2 rounded-lg bg-[#16191F]">
          <p className="text-xs text-gray-500">Signed in as</p>
          <p className="text-xs font-medium text-gray-200 truncate">{adminEmail}</p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>Logout</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop fixed sidebar */}
      <aside className="hidden lg:block shrink-0">{content}</aside>

      {/* Mobile drawer overlay */}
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
