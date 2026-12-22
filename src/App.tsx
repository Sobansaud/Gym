import { useCallback, useEffect, useMemo, useState } from 'react';
import { Menu, UserPlus } from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  getTodayStr,
} from './lib/dateUtils';
import {
  cleanUserErrorMessage,
  deleteMemberAndRecords,
  markMemberInactive,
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
  ToastMessage,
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
import { MemberProfilePage } from './pages/MemberProfilePage';

const DEFAULT_EXPIRING_SOON_DAYS = 7;
const DEFAULT_MONTHLY_FEE = 4500;
const ADMIN_UID = 'admin';

function GymManagementShell() {
  const [activeNav, setActiveNav] = useState<NavSection>('members-hub');
  const [prevNav, setPrevNav] = useState<NavSection>('members-hub');

  const [hubTab, setHubTab] = useState<MembersHubTab>('add-member');
  const [directoryTab, setDirectoryTab] = useState<MembersDirectoryTab>('total-members');
  const [attendanceTab, setAttendanceTab] = useState<AttendanceSectionTab>('members-attendance');
  const [paymentsTab, setPaymentsTab] = useState<PaymentsTab>('members-cash');
  const [paymentDateTab, setPaymentDateTab] = useState<PaymentDateTab>('tomorrow');
  const [grandTotalTab, setGrandTotalTab] = useState<GrandTotalTab>('cash-membership-walkin');

  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [memberToEdit, setMemberToEdit] = useState<Member | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    return members.filter(
      (m) => computeEffectiveStatus(m.renewalDate, m.status, todayStr) === 'Expired'
    ).length;
  }, [members]);

  const selectedMember = useMemo(
    () => members.find((m) => m.memberId === selectedMemberId),
    [members, selectedMemberId]
  );

  const navigateTo = (section: NavSection) => {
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

  const handleMarkInactive = async (member: Member) => {
    try {
      await markMemberInactive(member.memberId);
      notify(
        'info',
        'Member Marked Inactive',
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
    'payment-date-section': 'Payment Date',
    'grand-total-section': 'Grand Total',
    'member-profile': 'Member Profile & Calendar',
  };

  return (
    <div className="min-h-screen bg-[#0F1115] text-zinc-100 flex">
      <Sidebar
        activeNav={activeNav}
        gymName="IronPulse Gym"
        totalMembersCount={members.length}
        expiredCount={expiredCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={navigateTo}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-16 px-4 sm:px-6 lg:px-8 border-b border-white/10 bg-[#12141A] flex items-center justify-between gap-4 sticky top-0 z-20">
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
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
              activeTab={hubTab}
              onTabChange={setHubTab}
              members={members}
              loading={membersLoading}
              defaultMonthlyFee={DEFAULT_MONTHLY_FEE}
              adminUid={ADMIN_UID}
              memberToEdit={memberToEdit}
              onSetMemberToEdit={setMemberToEdit}
              onNotify={notify}
            />
          )}

          {activeNav === 'members-directory' && (
            <MembersDirectoryPage
              activeTab={directoryTab}
              onTabChange={setDirectoryTab}
              members={members}
              loading={membersLoading}
              expiringSoonDays={DEFAULT_EXPIRING_SOON_DAYS}
              onViewProfile={openMemberProfile}
              onMarkInactive={handleMarkInactive}
              onGoToPayments={() => {
                setPaymentsTab('members-cash');
                setActiveNav('payments-section');
              }}
            />
          )}

          {activeNav === 'attendance-section' && (
            <AttendanceSectionPage
              activeTab={attendanceTab}
              onTabChange={setAttendanceTab}
              members={members}
              adminUid={ADMIN_UID}
              onOpenMemberProfile={openMemberProfile}
              onNotify={notify}
            />
          )}

          {activeNav === 'payments-section' && (
            <PaymentsPage
              activeTab={paymentsTab}
              onTabChange={setPaymentsTab}
              members={members}
              onOpenMemberProfile={openMemberProfile}
              onNotify={notify}
            />
          )}

          {activeNav === 'payment-date-section' && (
            <PaymentDatePage
              activeTab={paymentDateTab}
              onTabChange={setPaymentDateTab}
              members={members}
              onGoToPayments={() => {
                setPaymentsTab('members-cash');
                setActiveNav('payments-section');
              }}
              onNotify={notify}
            />
          )}

          {activeNav === 'grand-total-section' && (
            <GrandTotalPage
              activeTab={grandTotalTab}
              onTabChange={setGrandTotalTab}
              onNotify={notify}
            />
          )}

          {activeNav === 'member-profile' && (
            <MemberProfilePage
              member={selectedMember}
              expiringSoonDays={DEFAULT_EXPIRING_SOON_DAYS}
              adminUid={ADMIN_UID}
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

export default function App() {
  return (
    <ErrorBoundary>
      <GymManagementShell />
    </ErrorBoundary>
  );
}
