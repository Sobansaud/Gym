import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  User,
} from 'firebase/auth';
import { Loader2, Menu, UserPlus } from 'lucide-react';
import { auth, cleanUserErrorMessage, PASSWORD_ADMIN_EMAIL } from './lib/firebase';
import { computeEffectiveStatus, formatDisplayDate, getTodayStr, isExpiringSoon } from './lib/dateUtils';
import {
  buildDefaultGymSettings,
  deleteMemberAndRecords,
  seedDemoDataIfNeeded,
  subscribeMembers,
  subscribeTodayAttendance,
  verifyAdminAccess,
} from './services/gymService';
import {
  AttendanceRecord,
  GymSettings,
  Member,
  NavSection,
  ToastMessage,
} from './types/gym';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/ToastContainer';
import { ConfirmModal } from './components/ConfirmModal';
import { LoginScreen } from './components/LoginScreen';
import { Sidebar } from './components/Sidebar';
import { DashboardPage } from './pages/DashboardPage';
import { AddEditMemberPage } from './pages/AddEditMemberPage';
import { ViewMembersPage } from './pages/ViewMembersPage';
import { MemberProfilePage } from './pages/MemberProfilePage';
import { AttendanceHubPage } from './pages/AttendanceHubPage';
import { RenewalsPage } from './pages/RenewalsPage';
import { SettingsPage } from './pages/SettingsPage';

function GymManagementShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [memberToEdit, setMemberToEdit] = useState<Member | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [members, setMembers] = useState<Member[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord[]>([]);
  const [settings, setSettings] = useState<GymSettings>(() => buildDefaultGymSettings('init'));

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

  // Auth Readiness Gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (!nextUser) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      try {
        const hasPasswordProvider = nextUser.providerData.some(
          (p) => p.providerId === 'password'
        );
        const allowed = await verifyAdminAccess(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified,
          hasPasswordProvider
        );
        setIsAdmin(allowed);
      } catch {
        setIsAdmin(false);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Fast non-blocking subscriptions + one-time demo seed
  useEffect(() => {
    if (!authReady || !user || !isAdmin) return;

    let active = true;
    const todayStr = getTodayStr();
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

    const unsubToday = subscribeTodayAttendance(
      todayStr,
      (records) => {
        if (active) setTodayAttendance(records);
      },
      (err) => {
        if (active) notify('error', 'Failed to load today attendance', err.message);
      }
    );

    seedDemoDataIfNeeded(user.uid, false)
      .then((res) => {
        if (!active) return;
        setSettings(res.settings);
        if (res.seeded) {
          notify('info', 'Sample Members Ready', 'Added 6 sample Pakistani gym members and attendance entries.');
        }
      })
      .catch((err) => {
        if (active) {
          notify(
            'error',
            'Initialization Warning',
            err instanceof Error ? err.message : 'Failed to initialize settings.'
          );
        }
      });

    return () => {
      active = false;
      unsubMembers();
      unsubToday();
    };
  }, [authReady, user?.uid, isAdmin]);

  const handleEmailPasswordAuth = async (
    email: string,
    password: string,
    mode: 'signin' | 'register'
  ) => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      if (mode === 'register') {
        if (email.trim().toLowerCase() !== PASSWORD_ADMIN_EMAIL) {
          setAuthError(
            `First-time setup is restricted to the configured admin email (${PASSWORD_ADMIN_EMAIL}).`
          );
          return;
        }
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        try {
          await signInWithEmailAndPassword(auth, email.trim(), password);
        } catch (err: unknown) {
          const code = (err as { code?: string })?.code || '';
          if (code === 'auth/user-not-found' && email.trim().toLowerCase() === PASSWORD_ADMIN_EMAIL) {
            await createUserWithEmailAndPassword(auth, email.trim(), password);
          } else {
            throw err;
          }
        }
      }
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setAuthError('Email/Password sign-in is not enabled yet in project authentication settings.');
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        setAuthError(
          'Invalid email or password. If logging in for the first time, switch to "First-Time Setup" above.'
        );
      } else if (code === 'auth/email-already-in-use') {
        setAuthError('This admin account already exists. Switch to "Sign In" and enter your password.');
      } else {
        setAuthError(cleanUserErrorMessage(err instanceof Error ? err.message : 'Authentication failed.'));
      }
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setMembers([]);
      setTodayAttendance([]);
      setSelectedMemberId(null);
      setActiveNav('dashboard');
    } catch (err) {
      notify('error', 'Sign Out Failed', err instanceof Error ? err.message : String(err));
    }
  };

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
        setActiveNav('members');
      }
      setDeleteTarget(null);
    } catch (err) {
      notify('error', 'Delete Failed', err instanceof Error ? err.message : String(err));
    } finally {
      setDeleting(false);
    }
  };

  const expiringSoonDays = settings.expiringSoonDays ?? 7;

  const expiringBadgeCount = useMemo(() => {
    const todayStr = getTodayStr();
    return members.filter((m) => {
      const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
      if (eff === 'Expired') return true;
      return isExpiringSoon(m.renewalDate, eff, expiringSoonDays, todayStr);
    }).length;
  }, [members, expiringSoonDays]);

  const selectedMember = useMemo(
    () => members.find((m) => m.memberId === selectedMemberId),
    [members, selectedMemberId]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#08090C] flex items-center justify-center">
        <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <LoginScreen
        user={user}
        isUnauthorized={Boolean(user && !isAdmin)}
        authLoading={authBusy}
        authError={authError}
        onEmailPasswordAuth={handleEmailPasswordAuth}
        onSignOut={handleLogout}
      />
    );
  }

  const navigateTo = (section: NavSection) => {
    if (section !== 'add-member') {
      setMemberToEdit(null);
    }
    setActiveNav(section);
  };

  const openMemberProfile = (memberId: string) => {
    setSelectedMemberId(memberId);
    setMemberToEdit(null);
    setActiveNav('member-profile');
  };

  const openEditMember = (member: Member) => {
    setMemberToEdit(member);
    setActiveNav('add-member');
  };

  const pageTitleMap: Record<NavSection, string> = {
    dashboard: 'Dashboard',
    'add-member': memberToEdit ? 'Edit Member' : 'Add Member',
    members: 'View Members',
    'member-profile': 'Member Profile',
    attendance: 'Attendance',
    renewals: 'Renewals',
    settings: 'Settings',
  };

  return (
    <div className="min-h-screen bg-[#08090C] text-gray-100 flex">
      <Sidebar
        activeNav={activeNav}
        gymName={settings.gymName || 'IronPulse Gym'}
        adminEmail={user.email || ''}
        expiringCount={expiringBadgeCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={navigateTo}
        onLogout={handleLogout}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-white/10 bg-[#0E1015]/95 backdrop-blur-xs flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-gray-300 hover:text-white rounded-lg cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-white font-display truncate">
              {pageTitleMap[activeNav]}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs font-mono text-gray-400">
              {formatDisplayDate(getTodayStr())}
            </span>
            {activeNav !== 'add-member' && (
              <button
                type="button"
                onClick={() => navigateTo('add-member')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Member</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeNav === 'dashboard' && (
            <DashboardPage
              members={members}
              todayAttendance={todayAttendance}
              expiringSoonDays={expiringSoonDays}
              adminUid={user.uid}
              loading={membersLoading}
              onNavigate={navigateTo}
              onOpenProfile={openMemberProfile}
              onNotify={notify}
            />
          )}

          {activeNav === 'add-member' && (
            <AddEditMemberPage
              key={memberToEdit ? `edit-${memberToEdit.memberId}` : 'add-new'}
              mode={memberToEdit ? 'edit' : 'add'}
              existingMembers={members}
              memberToEdit={memberToEdit}
              defaultMonthlyFee={settings.defaultMonthlyFee ?? 4500}
              adminUid={user.uid}
              onSaved={(savedId) => {
                setMemberToEdit(null);
                setSelectedMemberId(savedId);
                setActiveNav('member-profile');
              }}
              onCancel={() => {
                if (memberToEdit) {
                  setMemberToEdit(null);
                  setSelectedMemberId(memberToEdit.memberId);
                  setActiveNav('member-profile');
                } else {
                  setActiveNav('members');
                }
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'members' && (
            <ViewMembersPage
              members={members}
              expiringSoonDays={expiringSoonDays}
              loading={membersLoading}
              onAddNew={() => {
                setMemberToEdit(null);
                setActiveNav('add-member');
              }}
              onViewProfile={openMemberProfile}
              onEditMember={openEditMember}
              onDeleteRequest={(m) => setDeleteTarget(m)}
            />
          )}

          {activeNav === 'member-profile' && (
            <MemberProfilePage
              member={selectedMember}
              expiringSoonDays={expiringSoonDays}
              adminUid={user.uid}
              onBack={() => setActiveNav('members')}
              onEdit={openEditMember}
              onDeleteRequest={(m) => setDeleteTarget(m)}
              onNotify={notify}
            />
          )}

          {activeNav === 'attendance' && (
            <AttendanceHubPage
              members={members}
              adminUid={user.uid}
              onOpenMemberProfile={openMemberProfile}
              onNotify={notify}
            />
          )}

          {activeNav === 'renewals' && (
            <RenewalsPage
              members={members}
              expiringSoonDays={expiringSoonDays}
              onOpenProfile={openMemberProfile}
              onNotify={notify}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsPage
              settings={settings}
              members={members}
              adminUid={user.uid}
              adminEmail={user.email || ''}
              onSettingsUpdated={setSettings}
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

export default function App() {
  return (
    <ErrorBoundary>
      <GymManagementShell />
    </ErrorBoundary>
  );
}
