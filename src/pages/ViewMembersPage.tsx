import { useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  Eye,
  Pencil,
  Trash2,
  CreditCard,
  Users,
  Calendar,
} from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  formatPKR,
  getDaysUntil,
  getTodayStr,
  isExpiringSoon,
} from '../lib/dateUtils';
import { Member } from '../types/gym';
import { StatusLabel } from '../components/StatusLabel';

type StatusFilter = 'all' | 'Active' | 'Expired' | 'Inactive';
type RenewalFilter = 'all' | 'expiring-7' | 'overdue' | 'this-month' | 'exact-date';
type SortOrder = 'newest' | 'oldest' | 'name-asc' | 'renewal-soonest';

interface ViewMembersPageProps {
  members: Member[];
  expiringSoonDays: number;
  loading: boolean;
  onAddNew: () => void;
  onViewProfile: (memberId: string) => void;
  onEditMember: (member: Member) => void;
  onDeleteRequest: (member: Member) => void;
}

export function ViewMembersPage({
  members,
  expiringSoonDays,
  loading,
  onAddNew,
  onViewProfile,
  onEditMember,
  onDeleteRequest,
}: ViewMembersPageProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [renewalFilter, setRenewalFilter] = useState<RenewalFilter>('all');
  const [exactRenewalDate, setExactRenewalDate] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');

  const todayStr = getTodayStr();
  const currentMonthPrefix = todayStr.slice(0, 7);

  const filteredMembers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();

    const result = members.filter((m) => {
      const effectiveStatus = computeEffectiveStatus(m.renewalDate, m.status, todayStr);

      if (q) {
        const matchesName = m.fullName.toLowerCase().includes(q);
        const matchesPhone = m.phone.toLowerCase().includes(q);
        const matchesId = m.memberId.toLowerCase().includes(q);
        if (!matchesName && !matchesPhone && !matchesId) return false;
      }

      if (statusFilter !== 'all' && effectiveStatus !== statusFilter) {
        return false;
      }

      if (renewalFilter === 'expiring-7') {
        if (!isExpiringSoon(m.renewalDate, effectiveStatus, expiringSoonDays, todayStr)) {
          return false;
        }
      } else if (renewalFilter === 'overdue') {
        if (effectiveStatus === 'Inactive' || m.renewalDate >= todayStr) return false;
      } else if (renewalFilter === 'this-month') {
        if (!m.renewalDate.startsWith(currentMonthPrefix)) return false;
      } else if (renewalFilter === 'exact-date' && exactRenewalDate) {
        if (m.renewalDate !== exactRenewalDate) return false;
      }

      return true;
    });

    result.sort((a, b) => {
      if (sortOrder === 'newest') {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return tb - ta;
      }
      if (sortOrder === 'oldest') {
        const ta = a.createdAt?.toMillis?.() ?? 0;
        const tb = b.createdAt?.toMillis?.() ?? 0;
        return ta - tb;
      }
      if (sortOrder === 'name-asc') {
        return a.fullName.localeCompare(b.fullName);
      }
      return a.renewalDate.localeCompare(b.renewalDate);
    });

    return result;
  }, [
    members,
    searchTerm,
    statusFilter,
    renewalFilter,
    exactRenewalDate,
    sortOrder,
    todayStr,
    currentMonthPrefix,
    expiringSoonDays,
  ]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white font-display tracking-tight">
            All Gym Members
          </h2>
          <p className="text-sm text-gray-400 mt-0.5">
            Showing <span className="font-mono tabular-nums text-white">{filteredMembers.length}</span>{' '}
            of <span className="font-mono tabular-nums text-white">{members.length}</span> members
          </p>
        </div>

        <button
          type="button"
          onClick={onAddNew}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" />
          <span>Add Member</span>
        </button>
      </div>

      {/* Search, Filters & Sort Controls */}
      <div className="bg-[#131519] border border-white/10 rounded-xl p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search Input */}
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by name, phone number, or Member ID..."
              className="w-full pl-10 pr-3.5 py-2 text-sm bg-[#0B0C0E] border border-white/10 rounded-lg text-white placeholder:text-gray-500 focus:outline-none focus:border-orange-500"
            />
          </div>

          {/* Renewal Filter */}
          <div className="md:col-span-4 flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by renewal date"
              value={renewalFilter}
              onChange={(e) => setRenewalFilter(e.target.value as RenewalFilter)}
              className="flex-1 min-w-[160px] px-3 py-2 text-sm bg-[#0B0C0E] border border-white/10 rounded-lg text-gray-200 focus:outline-none focus:border-orange-500"
            >
              <option value="all">Renewal: All Dates</option>
              <option value="expiring-7">Expiring Within {expiringSoonDays} Days</option>
              <option value="overdue">Overdue / Past Renewal</option>
              <option value="this-month">Renewing This Month</option>
              <option value="exact-date">Specific Renewal Date...</option>
            </select>

            {renewalFilter === 'exact-date' && (
              <div className="relative">
                <Calendar className="w-3.5 h-3.5 text-gray-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={exactRenewalDate}
                  onChange={(e) => setExactRenewalDate(e.target.value)}
                  className="pl-8 pr-2 py-2 text-xs font-mono bg-[#0B0C0E] border border-white/10 rounded-lg text-white focus:outline-none focus:border-orange-500"
                />
              </div>
            )}
          </div>

          {/* Sort Order */}
          <div className="md:col-span-3">
            <select
              aria-label="Sort members"
              value={sortOrder}
              onChange={(e) => setSortOrder(e.target.value as SortOrder)}
              className="w-full px-3 py-2 text-sm bg-[#0B0C0E] border border-white/10 rounded-lg text-gray-200 focus:outline-none focus:border-orange-500"
            >
              <option value="newest">Sort: Newest Members</option>
              <option value="oldest">Sort: Oldest Members</option>
              <option value="name-asc">Sort: Name (A–Z)</option>
              <option value="renewal-soonest">Sort: Renewal Date</option>
            </select>
          </div>
        </div>

        {/* Status Segmented Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {(
            [
              { id: 'all', label: 'All Members' },
              { id: 'Active', label: 'Active Members' },
              { id: 'Expired', label: 'Expired Members' },
              { id: 'Inactive', label: 'Inactive Members' },
            ] as { id: StatusFilter; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                statusFilter === tab.id
                  ? 'bg-orange-500 text-white'
                  : 'bg-[#0B0C0E] text-gray-400 hover:text-gray-100 border border-white/8'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content: Loading / Empty / Table + Mobile Cards */}
      {loading ? (
        <div className="bg-[#131519] border border-white/10 rounded-xl p-6 space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-12 bg-white/5 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : filteredMembers.length === 0 ? (
        <div className="bg-[#131519] border border-white/10 rounded-xl p-12 text-center space-y-3">
          <Users className="w-10 h-10 text-gray-600 mx-auto" />
          <h3 className="text-base font-semibold text-white font-display">No matching members</h3>
          <p className="text-sm text-gray-400 max-w-md mx-auto">
            {members.length === 0
              ? 'Your member directory is empty. Add your first gym member to get started.'
              : 'Try adjusting your search keywords, status filter, or renewal date filter.'}
          </p>
          {members.length === 0 && (
            <button
              type="button"
              onClick={onAddNew}
              className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add First Member</span>
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden lg:block bg-[#131519] border border-white/10 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/10 bg-[#0E1014] text-xs font-medium text-gray-400">
                    <th className="py-3.5 px-4">Member ID</th>
                    <th className="py-3.5 px-4">ID Card</th>
                    <th className="py-3.5 px-4">Name</th>
                    <th className="py-3.5 px-4">WhatsApp Number</th>
                    <th className="py-3.5 px-4 text-right">Monthly Fee</th>
                    <th className="py-3.5 px-4">Renewal Date</th>
                    <th className="py-3.5 px-4">Status</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8 text-sm">
                  {filteredMembers.map((member) => {
                    const effective = computeEffectiveStatus(
                      member.renewalDate,
                      member.status,
                      todayStr
                    );
                    const daysLeft = getDaysUntil(member.renewalDate, todayStr);
                    const expSoon = isExpiringSoon(
                      member.renewalDate,
                      effective,
                      expiringSoonDays,
                      todayStr
                    );

                    return (
                      <tr
                        key={member.memberId}
                        className="hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-3 px-4 font-mono text-xs text-orange-300 whitespace-nowrap">
                          {member.memberId}
                        </td>
                        <td className="py-3 px-4">
                          {member.idCardThumb ? (
                            <img
                              src={member.idCardThumb}
                              alt={`${member.fullName} ID card`}
                              className="w-12 h-8 object-cover rounded border border-white/15"
                            />
                          ) : (
                            <div className="w-12 h-8 rounded bg-[#1B1E24] border border-white/10 flex items-center justify-center text-gray-500">
                              <CreditCard className="w-4 h-4" />
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <button
                            type="button"
                            onClick={() => onViewProfile(member.memberId)}
                            className="font-medium text-white hover:text-orange-400 text-left cursor-pointer transition-colors"
                          >
                            {member.fullName}
                          </button>
                          {member.isDemo && (
                            <span className="ml-2 text-[11px] text-gray-500">· Demo</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs text-gray-300 whitespace-nowrap">
                          {member.phone}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-gray-200 whitespace-nowrap">
                          {formatPKR(member.monthlyFee)}
                        </td>
                        <td className="py-3 px-4 font-mono tabular-nums text-xs text-gray-300 whitespace-nowrap">
                          {formatDisplayDate(member.renewalDate)}
                        </td>
                        <td className="py-3 px-4">
                          <StatusLabel
                            status={effective}
                            expiringSoon={expSoon}
                            daysLeft={daysLeft}
                          />
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => onViewProfile(member.memberId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-200 bg-[#1B1E24] hover:bg-[#252A33] border border-white/10 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Details</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditMember(member)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-200 bg-[#1B1E24] hover:bg-[#252A33] border border-white/10 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteRequest(member)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 rounded-lg cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Card Layout */}
          <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredMembers.map((member) => {
              const effective = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
              const daysLeft = getDaysUntil(member.renewalDate, todayStr);
              const expSoon = isExpiringSoon(
                member.renewalDate,
                effective,
                expiringSoonDays,
                todayStr
              );

              return (
                <div
                  key={member.memberId}
                  className="bg-[#131519] border border-white/10 rounded-xl p-4 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {member.idCardThumb ? (
                        <img
                          src={member.idCardThumb}
                          alt={`${member.fullName} ID card`}
                          className="w-14 h-10 object-cover rounded border border-white/15 shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-10 rounded bg-[#1B1E24] border border-white/10 flex items-center justify-center text-gray-500 shrink-0">
                          <CreditCard className="w-4 h-4" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate">
                          {member.fullName}
                        </p>
                        <p className="text-xs font-mono text-orange-300">
                          {member.memberId}
                          {member.isDemo ? ' · Demo' : ''}
                        </p>
                      </div>
                    </div>
                    <StatusLabel status={effective} expiringSoon={expSoon} daysLeft={daysLeft} />
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-gray-500 block">WhatsApp</span>
                      <span className="font-mono text-gray-200">{member.phone}</span>
                    </div>
                    <div>
                      <span className="text-gray-500 block">Monthly Fee</span>
                      <span className="font-mono tabular-nums text-gray-200">
                        {formatPKR(member.monthlyFee)}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-gray-500 block">Renewal Date</span>
                      <span className="font-mono tabular-nums text-gray-200">
                        {formatDisplayDate(member.renewalDate)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-white/8">
                    <button
                      type="button"
                      onClick={() => onViewProfile(member.memberId)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-orange-500 hover:bg-orange-600 rounded-lg cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View Details</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditMember(member)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium text-gray-200 bg-[#1B1E24] border border-white/10 rounded-lg cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRequest(member)}
                      className="inline-flex items-center justify-center p-2 text-xs font-medium text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg cursor-pointer"
                      aria-label={`Delete ${member.fullName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
