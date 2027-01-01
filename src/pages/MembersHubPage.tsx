import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CreditCard,
  Loader2,
  Pencil,
  Phone,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  getDaysUntil,
  getTodayStr,
} from '../lib/dateUtils';
import { Member, MembersHubTab, UserRole } from '../types/gym';
import { StatusLabel } from '../components/StatusLabel';
import { AddEditMemberPage } from './AddEditMemberPage';

interface MembersHubPageProps {
  role: UserRole;
  activeTab: MembersHubTab;
  onTabChange: (tab: MembersHubTab) => void;
  members: Member[];
  loading: boolean;
  defaultMonthlyFee: number;
  adminUid: string;
  memberToEdit: Member | null;
  onSetMemberToEdit: (member: Member | null) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function MembersHubPage({
  role,
  activeTab,
  onTabChange,
  members,
  loading,
  defaultMonthlyFee,
  adminUid,
  memberToEdit,
  onSetMemberToEdit,
  onNotify,
}: MembersHubPageProps) {
  const [editSearch, setEditSearch] = useState('');
  const [expiredSearch, setExpiredSearch] = useState('');

  const todayStr = getTodayStr();

  const expiredMembers = useMemo(() => {
    return members
      .filter((m) => {
        const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
        return eff === 'Expired' || eff === 'Inactive';
      })
      .sort((a, b) => a.renewalDate.localeCompare(b.renewalDate));
  }, [members, todayStr]);

  const filteredEditMembers = useMemo(() => {
    const q = editSearch.trim().toLowerCase();
    return members.filter((m) => {
      const eff = computeEffectiveStatus(m.renewalDate, m.status, todayStr);
      // Do NOT show Expired members in Edit Member tab
      if (eff === 'Expired') return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        m.memberId.toLowerCase().includes(q)
      );
    });
  }, [members, editSearch, todayStr]);

  const filteredExpiredMembers = useMemo(() => {
    const q = expiredSearch.trim().toLowerCase();
    if (!q) return expiredMembers;
    return expiredMembers.filter(
      (m) =>
        m.fullName.toLowerCase().includes(q) ||
        m.memberId.toLowerCase().includes(q) ||
        m.phone.toLowerCase().includes(q)
    );
  }, [expiredMembers, expiredSearch]);

  const tabs: {
    id: MembersHubTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }[] = [
    {
      id: 'add-member',
      label: memberToEdit ? 'Update Member' : 'Add Member',
      icon: UserPlus,
    },
    {
      id: 'edit-member',
      label: 'Edit Member',
      icon: Pencil,
      badge: members.filter((m) => computeEffectiveStatus(m.renewalDate, m.status, todayStr) !== 'Expired').length,
    },
  ];

  const handleEditClick = (member: Member) => {
    onSetMemberToEdit(member);
    onTabChange('add-member');
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div>
        <h2 className="text-2xl font-bold text-white font-display tracking-tight">
          Add / Edit Members
        </h2>
        <p className="text-sm text-zinc-400 mt-0.5">
          Add new members (auto start &amp; next-month renewal) or edit existing member details.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-blue-400/15 pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id !== 'add-member') {
                  onSetMemberToEdit(null);
                }
                onTabChange(tab.id);
              }}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-gradient-to-r from-blue-600 to-sky-500 text-white shadow-md shadow-blue-600/25'
                  : 'bg-[#0B1224] text-zinc-300 hover:text-white border border-blue-400/15'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && (
                <span
                  className={`px-1.5 py-0.5 text-xs font-mono tabular-nums rounded-md ${
                    active ? 'bg-black/15 text-zinc-950' : 'bg-white/10 text-zinc-300'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Add / Update Member */}
      {activeTab === 'add-member' && (
        <AddEditMemberPage
          key={memberToEdit ? `edit-${memberToEdit.memberId}` : `add-${members.length}`}
          mode={memberToEdit ? 'edit' : 'add'}
          existingMembers={members}
          memberToEdit={memberToEdit}
          defaultMonthlyFee={defaultMonthlyFee}
          adminUid={adminUid}
          onSaved={() => {
            onSetMemberToEdit(null);
            onTabChange('edit-member');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onCancel={() => {
            onSetMemberToEdit(null);
            onTabChange('edit-member');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onNotify={onNotify}
        />
      )}

      {/* TAB 2: Edit Member (Only Edit Button, no View or Delete) */}
      {activeTab === 'edit-member' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={editSearch}
                onChange={(e) => setEditSearch(e.target.value)}
                placeholder="Search member by name or ID..."
                className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-500/70 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onSetMemberToEdit(null);
                onTabChange('add-member');
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 text-white shadow-md shadow-blue-600/20 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add New Member</span>
            </button>
          </div>

          <div className="gym-card rounded-xl overflow-hidden">
            {loading ? (
              <div className="p-12 flex items-center justify-center gap-2 text-sm text-zinc-400">
                <Loader2 className="w-5 h-5 text-zinc-300 animate-spin" />
                <span>Loading members...</span>
              </div>
            ) : filteredEditMembers.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Users className="w-10 h-10 text-zinc-600 mx-auto" />
                <p className="text-sm font-medium text-white">No members found</p>
                <p className="text-xs text-zinc-400">
                  {members.length === 0
                    ? 'Click "Add Member" to register your first gym member.'
                    : 'Try adjusting your search query.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {filteredEditMembers.map((member) => {
                  const eff = computeEffectiveStatus(
                    member.renewalDate,
                    member.status,
                    todayStr
                  );
                  const avatarSrc = member.profilePicture || (member.hasIdCard ? member.idCardThumb : '');
                  return (
                    <div
                      key={member.memberId}
                      className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {avatarSrc ? (
                          <img
                            src={avatarSrc}
                            alt={member.fullName}
                            className="w-11 h-11 rounded-xl object-cover border border-blue-400/30 shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-xl bg-white/5 border border-blue-400/15 flex items-center justify-center text-zinc-500 shrink-0">
                            <CreditCard className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded shrink-0">
                              {member.memberId}
                            </span>
                            <span className="text-sm font-semibold text-white truncate">
                              {member.fullName}
                            </span>
                            <StatusLabel status={eff} />
                          </div>
                          <p className="text-xs font-mono text-zinc-400 flex items-center gap-1.5">
                            <Phone className="w-3 h-3 text-zinc-500 shrink-0" />
                            <span>{member.phone}</span>
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                        <button
                          type="button"
                          onClick={() => handleEditClick(member)}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-md shadow-blue-600/20 rounded-lg transition-all cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: Expired Members */}
      {activeTab === 'expired-members' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={expiredSearch}
              onChange={(e) => setExpiredSearch(e.target.value)}
              placeholder="Search expired members by name, ID, or phone..."
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#0B1224] border border-blue-500/70 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          <div className="gym-card rounded-xl overflow-hidden">
            {filteredExpiredMembers.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <AlertTriangle className="w-10 h-10 text-zinc-500 mx-auto" />
                <p className="text-sm font-medium text-white">No expired members</p>
                <p className="text-xs text-zinc-400">
                  All active memberships are currently up to date.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/8">
                {filteredExpiredMembers.map((member) => {
                  const daysOverdue = Math.abs(getDaysUntil(member.renewalDate, todayStr));
                  return (
                    <div
                      key={member.memberId}
                      className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-white/[0.02]"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="text-xs font-mono text-zinc-300 bg-white/5 px-2 py-0.5 rounded">
                            {member.memberId}
                          </span>
                          <span className="text-sm font-semibold text-white">
                            {member.fullName}
                          </span>
                          <StatusLabel
                            status={member.status === 'Inactive' ? 'Inactive' : 'Expired'}
                            daysLeft={-daysOverdue}
                          />
                        </div>
                        <p className="text-xs text-zinc-400 font-mono">
                          Phone: {member.phone} · Renewal: {formatDisplayDate(member.renewalDate)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditClick(member)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-zinc-100 bg-[#111B33] hover:bg-[#192748] border border-blue-400/15 rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
