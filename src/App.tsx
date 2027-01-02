import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Lock,
  Menu,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  getTodayStr,
} from './lib/dateUtils';
import {
  cleanUserErrorMessage,
  deleteMemberAndRecords,
  markMemberExpired,
  subscribeMembers,
} from './services/gymService';
import {
  AttendanceSectionTab,
  GrandTotalTab,
  Member,
  MembersDirectoryTab,
  MembersHubTab,
  NavSection,
  PaymentDateTab,
  PaymentsTab,
  StockTab,
  ToastMessage,
  UserRole,
} from './types/gym';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { ConfirmModal } from './components/ConfirmModal';
import { Sidebar } from './components/Sidebar';
import { MembersHubPage } from './pages/MembersHubPage';
import { MembersDirectoryPage } from './pages/MembersDirectoryPage';
import { AttendanceSectionPage } from './pages/AttendanceSectionPage';
import { PaymentsPage } from './pages/PaymentsPage';
import { PaymentDatePage } from './pages/PaymentDatePage';
import { GrandTotalPage } from './pages/GrandTotalPage';
import { StockPage } from './pages/StockPage';
import { ChangesMadeTodayPage } from './pages/ChangesMadeTodayPage';
import { SharwanPortalPage } from './pages/SharwanPortalPage';
import { MemberProfilePage } from './pages/MemberProfilePage';

const DEFAULT_EXPIRING_SOON_DAYS = 7;
const DEFAULT_MONTHLY_FEE = 110;
const ADMIN_PASSWORD = 'Gym12345@';
const ADMIN_AUTH_KEY = 'tough_gym_admin_authed';

type PortalRoute = 'welcome' | 'admin' | 'staff' | 'sharwan';

function parseRouteFromPath(pathname: string): PortalRoute {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/admin') return 'admin';
  if (clean === '/staff') return 'staff';
  if (clean === '/sharwan') return 'sharwan';
  return 'welcome';
}

function GymManagementShell({
  role,
  onExitPortal,
}: {
  role: UserRole;
  onExitPortal: () => void;
}) {
  const [activeNav, setActiveNav] = useState<NavSection>('members-directory');
  const [prevNav, setPrevNav] = useState<NavSection>('members-directory');

  const [hubTab, setHubTab] = useState<MembersHubTab>('add-member');
  const [directoryTab, setDirectoryTab] = useState<MembersDirectoryTab>('active-members');
  const [attendanceTab, setAttendanceTab] = useState<AttendanceSectionTab>('members-attendance');
  const [paymentsTab, setPaymentsTab] = useState<PaymentsTab>('members-cash');
  const [paymentDateTab, setPaymentDateTab] = useState<PaymentDateTab>('tomorrow');
  const [grandTotalTab, setGrandTotalTab] = useState<GrandTotalTab>('cash-membership-walkin');
  const [stockTab, setStockTab] = useState<StockTab>('current-stock');

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [preselectedPayMemberId, setPreselectedPayMemberId] = useState<string | null>(null);
  const [memberToEdit, setMemberToEdit] = useState<Member | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);

  const [members, setMembers] = useState<Member[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);

  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback(
    (type: ToastMessage['type'], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const cleanMessage = message ? cleanUserErrorMessage(message) : undefined;
      setToasts((prev) => [...prev, { id, type, title, message: cleanMessage }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  useEffect(() => {
    let active = true;
    setMembersLoading(true);

    const unsubMembers = subscribeMembers(
      (items) => {
        if (active) {
          setMembers(items);
          setMembersLoading(false);
        }
      },
      (err) => {
        if (active) {
          setMembersLoading(false);
          notify('error', 'Failed to load members', err.message);
        }
      }
    );

    return () => {
      active = false;
      unsubMembers();
    };
  }, [notify]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteMemberAndRecords(deleteTarget.memberId);
      notify(
        'success',
        'Member Deleted',
        `${deleteTarget.fullName} and all associated records were deleted.`
      );
      if (selectedMemberId === deleteTarget.memberId) {
        setSelectedMemberId(null);
        setActiveNav(prevNav);
      }
      if (memberToEdit?.memberId === deleteTarget.memberId) {
        setMemberToEdit(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      notify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  const expiredCount = useMemo(() => {
    const todayStr = getTodayStr();
    return members.filter((m) => {
      const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
      return eff === 'Expired' || eff === 'Inactive';
    }).length;
  }, [members]);

  const selectedMember = useMemo(
    () => members.find((m) => m.memberId === selectedMemberId),
    [members, selectedMemberId]
  );

  const navigateTo = (section: NavSection) => {
    // Always open the selected page on its FIRST tab option
    if (section === 'members-hub') {
      setMemberToEdit(null);
      setHubTab('add-member');
    } else if (section === 'members-directory') {
      setDirectoryTab('active-members');
    } else if (section === 'attendance-section') {
      setAttendanceTab('members-attendance');
    } else if (section === 'payments-section') {
      setPaymentsTab('members-cash');
    } else if (section === 'payment-date-section') {
      setPaymentDateTab('tomorrow');
    } else if (section === 'grand-total-section') {
      setGrandTotalTab('yesterday-staff-pay');
    } else if (section === 'stock-section') {
      setStockTab('current-stock');
    }
    setActiveNav(section);
  };

  const openMemberProfile = (memberId: string) => {
    setPrevNav(activeNav === 'member-profile' ? prevNav : activeNav);
    setSelectedMemberId(memberId);
    setMemberToEdit(null);
    setActiveNav('member-profile');
  };

  const openEditMember = (member: Member) => {
    setMemberToEdit(member);
    setHubTab('add-member');
    setActiveNav('members-hub');
  };

  const handleMarkExpired = async (member: Member) => {
    try {
      await markMemberExpired(member.memberId);
      notify(
        'info',
        'Member Marked Expired',
        `${member.fullName} moved to Expired Members.`
      );
    } catch (err) {
      notify('error', 'Action Failed', err instanceof Error ? err.message : String(err));
    }
  };

  const pageTitleMap: Record<NavSection, string> = {
    'members-hub': 'Add / Edit Members',
    'members-directory': 'Members',
    'attendance-section': 'Attendance',
    'payments-section': 'Payments',
    'payment-date-section': 'Membership Date',
    'grand-total-section': 'Grand Total',
    'stock-section': 'Stock',
    'changes-today-section': 'Changes Made Today',
    'member-profile': 'Member Profile & Calendar',
  };

  return (
    <div className="min-h-screen bg-[#060B18] gym-backdrop text-slate-100 flex">
      <Sidebar
        role={role}
        activeNav={activeNav}
        gymName="Tough Gym Fitness"
        totalMembersCount={members.length}
        expiredCount={expiredCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={navigateTo}
        onExitPortal={onExitPortal}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-blue-400/15 bg-[#080F22]/90 backdrop-blur-md flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-zinc-300 hover:text-white rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-white font-display truncate">
              {pageTitleMap[activeNav]}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs font-mono text-zinc-400">
              {formatDisplayDate(getTodayStr())}
            </span>
            <button
              type="button"
              onClick={() => {
                setMemberToEdit(null);
                setHubTab('add-member');
                setActiveNav('members-hub');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white text-xs font-semibold rounded-lg shadow-md shadow-blue-600/25 transition-all cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Member</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeNav === 'members-hub' && (
            <MembersHubPage
              role={role}
              activeTab={hubTab}
              onTabChange={setHubTab}
              members={members}
              loading={membersLoading}
              defaultMonthlyFee={DEFAULT_MONTHLY_FEE}
              adminUid={role}
              memberToEdit={memberToEdit}
              onSetMemberToEdit={setMemberToEdit}
              onNotify={notify}
            />
          )}

          {activeNav === 'members-directory' && (
            <MembersDirectoryPage
              role={role}
              activeTab={directoryTab}
              onTabChange={setDirectoryTab}
              members={members}
              loading={membersLoading}
              expiringSoonDays={DEFAULT_EXPIRING_SOON_DAYS}
              onViewProfile={openMemberProfile}
              onMarkExpired={handleMarkExpired}
              onGoToPayments={(memberId?: string) => {
                setPreselectedPayMemberId(memberId || null);
                setPaymentsTab('members-cash');
                setActiveNav('payments-section');
              }}
            />
          )}

          {activeNav === 'attendance-section' && (
            <AttendanceSectionPage
              role={role}
              activeTab={attendanceTab}
              onTabChange={setAttendanceTab}
              members={members}
              adminUid={role}
              onOpenMemberProfile={openMemberProfile}
              onNotify={notify}
            />
          )}

          {activeNav === 'payments-section' && (
            <PaymentsPage
              role={role}
              activeTab={paymentsTab}
              onTabChange={setPaymentsTab}
              members={members}
              initialMemberId={preselectedPayMemberId}
              onClearInitialMemberId={() => setPreselectedPayMemberId(null)}
              onOpenMemberProfile={openMemberProfile}
              onNotify={notify}
            />
          )}

          {activeNav === 'payment-date-section' && (
            <PaymentDatePage
              activeTab={paymentDateTab}
              onTabChange={setPaymentDateTab}
              members={members}
              onGoToPayments={(memberId?: string) => {
                setPreselectedPayMemberId(memberId || null);
                setPaymentsTab('members-cash');
                setActiveNav('payments-section');
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'grand-total-section' && (
            <GrandTotalPage
              role={role}
              activeTab={grandTotalTab}
              onTabChange={setGrandTotalTab}
              onNotify={notify}
            />
          )}

          {activeNav === 'stock-section' && (
            <StockPage
              role={role}
              activeTab={stockTab}
              onTabChange={setStockTab}
              onNotify={notify}
            />
          )}

          {activeNav === 'changes-today-section' && role === 'admin' && (
            <ChangesMadeTodayPage onNotify={notify} />
          )}

          {activeNav === 'member-profile' && (
            <MemberProfilePage
              role={role}
              member={selectedMember}
              expiringSoonDays={DEFAULT_EXPIRING_SOON_DAYS}
              adminUid={role}
              onBack={() => setActiveNav(prevNav)}
              onEdit={openEditMember}
              onDeleteRequest={(m) => setDeleteTarget(m)}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.fullName || 'Member'}?`}
        description={`This will permanently delete ${deleteTarget?.fullName || 'this member'} (${deleteTarget?.memberId || ''}), their ID card image, and all their attendance records. This action cannot be undone.`}
        confirmLabel="Delete Member"
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function WelcomeScreen({
  onSelectRoute,
}: {
  onSelectRoute: (route: PortalRoute) => void;
}) {
  return (
    <div className="min-h-screen bg-[#060B18] gym-backdrop text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-2xl w-full space-y-8 text-center">
        <div className="space-y-4">
          <img
            src="/logo.jpg"
            alt="Tough Gym Fitness Logo"
            className="w-32 h-32 rounded-2xl object-cover mx-auto border-2 border-blue-400/50 shadow-2xl shadow-blue-600/30"
          />
          <h1 className="text-3xl font-bold text-white font-display tracking-tight">
            Welcome to Tough Gym Fitness
          </h1>
          <p className="text-sm text-slate-400">
            Select your dashboard portal to manage members, attendance, payments, and daily totals.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
          <button
            type="button"
            onClick={() => onSelectRoute('staff')}
            className="gym-card rounded-2xl p-6 space-y-3 hover:border-blue-400/45 transition-all cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-blue-500/15 border border-blue-400/30 text-sky-300 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white font-display flex items-center justify-between">
                <span>Staff Dashboard</span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-300 transition-colors" />
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Front-desk daily operations for adding members, marking attendance, and recording today&apos;s payments.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onSelectRoute('admin')}
            className="gym-card rounded-2xl p-6 space-y-3 hover:border-blue-400/45 transition-all cursor-pointer group"
          >
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-sky-500 text-white flex items-center justify-center shadow-md shadow-blue-600/25">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white font-display flex items-center justify-between">
                <span>Admin Dashboard</span>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-300 transition-colors" />
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Password-protected full control with date calendars, delete actions, and complete revenue history.
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminPasswordGate({
  onAuthenticated,
  onBack,
}: {
  onAuthenticated: () => void;
  onBack: () => void;
}) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === ADMIN_PASSWORD) {
      sessionStorage.setItem(ADMIN_AUTH_KEY, 'true');
      onAuthenticated();
    } else {
      setError('Incorrect Admin password. Please try again.');
    }
  };

  return (
    <div className="min-h-screen bg-[#060B18] gym-backdrop text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full gym-card rounded-2xl p-6 space-y-5">
        <div className="space-y-2 text-center">
          <img
            src="/logo.jpg"
            alt="Tough Gym Fitness Logo"
            className="w-20 h-20 rounded-2xl object-cover mx-auto border border-blue-400/40 shadow-lg shadow-blue-600/25 mb-2"
          />
          <div className="inline-flex items-center gap-1.5 text-xs font-mono text-sky-300 uppercase tracking-wider">
            <Lock className="w-3.5 h-3.5" />
            <span>Protected Portal</span>
          </div>
          <h2 className="text-xl font-bold text-white font-display">Admin Dashboard Login</h2>
          <p className="text-xs text-slate-400">
            Enter the Admin password to access full Tough Gym Fitness controls.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/25 text-xs text-red-300">
              {error}
            </div>
          )}

          <div>
            <label htmlFor="admin-pass" className="block text-xs font-medium text-slate-300 mb-1.5">
              Password *
            </label>
            <input
              id="admin-pass"
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                setError('');
              }}
              placeholder="Enter admin password"
              className="w-full px-3.5 py-2.5 text-sm bg-[#060B18] border border-blue-400/20 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2.5 text-xs font-medium text-slate-300 bg-[#0D162C] hover:bg-[#132040] border border-blue-400/20 rounded-lg cursor-pointer"
            >
              Back
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-lg shadow-md shadow-blue-600/25 transition-all cursor-pointer"
            >
              Unlock Admin Dashboard
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function SharwanShell({ onExitPortal }: { onExitPortal: () => void }) {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const notify = useCallback(
    (type: ToastMessage['type'], title: string, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const cleanMessage = message ? cleanUserErrorMessage(message) : undefined;
      setToasts((prev) => [...prev, { id, type, title, message: cleanMessage }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );
  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <>
      <SharwanPortalPage onExitPortal={onExitPortal} onNotify={notify} />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default function App() {
  const [route, setRoute] = useState<PortalRoute>(() =>
    parseRouteFromPath(window.location.pathname)
  );
  const [adminAuthed, setAdminAuthed] = useState<boolean>(
    () => sessionStorage.getItem(ADMIN_AUTH_KEY) === 'true'
  );

  useEffect(() => {
    const onPopState = () => {
      setRoute(parseRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateRoute = (next: PortalRoute) => {
    const targetPath =
      next === 'admin'
        ? '/admin'
        : next === 'staff'
          ? '/staff'
          : next === 'sharwan'
            ? '/sharwan'
            : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
    setRoute(next);
  };

  const handleExitPortal = () => {
    if (route === 'admin') {
      sessionStorage.removeItem(ADMIN_AUTH_KEY);
      setAdminAuthed(false);
    }
    navigateRoute('welcome');
  };

  return (
    <ErrorBoundary>
      {route === 'welcome' && <WelcomeScreen onSelectRoute={navigateRoute} />}
      {route === 'admin' && !adminAuthed && (
        <AdminPasswordGate
          onAuthenticated={() => setAdminAuthed(true)}
          onBack={() => navigateRoute('welcome')}
        />
      )}
      {route === 'admin' && adminAuthed && (
        <GymManagementShell role="admin" onExitPortal={handleExitPortal} />
      )}
      {route === 'staff' && (
        <GymManagementShell role="staff" onExitPortal={handleExitPortal} />
      )}
      {route === 'sharwan' && (
        <SharwanShell onExitPortal={handleExitPortal} />
      )}
    </ErrorBoundary>
  );
}
