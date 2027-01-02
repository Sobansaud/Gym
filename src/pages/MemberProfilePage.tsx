import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CreditCard,
  Loader2,
  Maximize2,
  Pencil,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  computeEffectiveStatus,
  formatDisplayDate,
  formatPKR,
  getDaysUntil,
  getMemberDisplayName,
  getTodayStr,
  isExpiringSoon,
} from '../lib/dateUtils';
import { compressIdCardImage } from '../lib/imageUtils';
import { getMemberCard, uploadOrReplaceMemberCard } from '../services/gymService';
import { Member, UserRole } from '../types/gym';
import { StatusLabel } from '../components/StatusLabel';
import { MemberAttendanceCalendar } from '../components/MemberAttendanceCalendar';

interface MemberProfilePageProps {
  role?: UserRole;
  member: Member | undefined;
  expiringSoonDays: number;
  adminUid: string;
  onBack: () => void;
  onEdit: (member: Member) => void;
  onDeleteRequest: (member: Member) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function MemberProfilePage({
  role = 'admin',
  member,
  expiringSoonDays,
  adminUid,
  onBack,
  onEdit,
  onDeleteRequest,
  onNotify,
}: MemberProfilePageProps) {
  const [cardImageUrl, setCardImageUrl] = useState<string | null>(null);
  const [loadingCard, setLoadingCard] = useState<boolean>(false);
  const [uploadingCard, setUploadingCard] = useState<boolean>(false);
  const [lightboxOpen, setLightboxOpen] = useState<boolean>(false);
  const [profilePhotoOpen, setProfilePhotoOpen] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    if (!member) return;

    if (!member.hasIdCard) {
      setCardImageUrl(null);
      return;
    }

    setLoadingCard(true);
    getMemberCard(member.memberId)
      .then((card) => {
        if (!active) return;
        setCardImageUrl(card?.imageDataUrl || member.idCardThumb || null);
      })
      .catch(() => {
        if (active) setCardImageUrl(member.idCardThumb || null);
      })
      .finally(() => {
        if (active) setLoadingCard(false);
      });

    return () => {
      active = false;
    };
  }, [member?.memberId, member?.hasIdCard, member?.idCardThumb]);

  if (!member) {
    return (
      <div className="bg-[#0F172A] border border-blue-400/15 rounded-xl p-10 text-center space-y-4">
        <h3 className="text-lg font-semibold text-white font-display">Member Not Found</h3>
        <p className="text-sm text-slate-400">
          This member record may have been deleted or is no longer available.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 bg-cyan-500 hover:bg-cyan-600 text-white text-sm font-medium rounded-lg cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Members</span>
        </button>
      </div>
    );
  }

  const todayStr = getTodayStr();
  const effectiveStatus = computeEffectiveStatus(member.renewalDate, member.status, todayStr);
  const daysLeft = getDaysUntil(member.renewalDate, todayStr);
  const expSoon = isExpiringSoon(member.renewalDate, effectiveStatus, expiringSoonDays, todayStr);

  const handleQuickUploadCard = async (file: File | undefined) => {
    if (!file) return;
    setUploadingCard(true);
    try {
      const compressed = await compressIdCardImage(file);
      await uploadOrReplaceMemberCard(
        member.memberId,
        compressed.imageDataUrl,
        compressed.thumbDataUrl,
        compressed.mimeType,
        adminUid
      );
      setCardImageUrl(compressed.imageDataUrl);
      onNotify('success', 'ID Card Uploaded', `ID card updated for ${member.fullName}.`);
    } catch (err) {
      onNotify(
        'error',
        'Upload Failed',
        err instanceof Error ? err.message : 'Failed to upload ID card image.'
      );
    } finally {
      setUploadingCard(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-blue-400/15 text-slate-300 cursor-pointer shrink-0"
            aria-label="Back to Members"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          {member.profilePicture ? (
            <button
              type="button"
              onClick={() => setProfilePhotoOpen(true)}
              className="w-12 h-12 rounded-full overflow-hidden border-2 border-cyan-400/40 bg-[#0F172A] shrink-0 cursor-pointer hover:border-cyan-400 transition-colors"
              title="View Profile Picture"
            >
              <img
                src={member.profilePicture}
                alt={getMemberDisplayName(member.fullName, member.startDate, todayStr)}
                className="w-full h-full object-cover"
              />
            </button>
          ) : (
            <div className="w-12 h-12 rounded-full border border-blue-400/20 bg-[#0F172A] flex items-center justify-center shrink-0">
              <User className="w-6 h-6 text-slate-500" />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-bold text-white font-display tracking-tight">
                {getMemberDisplayName(member.fullName, member.startDate, todayStr)}
              </h2>
              <StatusLabel status={effectiveStatus} expiringSoon={expSoon} daysLeft={daysLeft} />
            </div>
            <p className="text-xs font-mono text-slate-400 mt-0.5">
              Member ID: <span className="text-cyan-400">{member.memberId}</span>
              {member.isDemo ? ' · Sample Demo Member' : ''}
            </p>
          </div>
        </div>

        {(role === 'admin' || effectiveStatus !== 'Expired') && (
          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => onEdit(member)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-[#1E293B] hover:bg-[#273549] border border-blue-400/15 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-4 h-4" />
              <span>Edit Member</span>
            </button>
            {role === 'admin' && (
              <button
                type="button"
                onClick={() => onDeleteRequest(member)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-red-400 bg-red-500/10 hover:bg-red-500/20 border border-red-500/25 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Member</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Member Info + ID Card Image */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Profile Details */}
        <section className="lg:col-span-7 bg-[#0F172A] border border-blue-400/15 rounded-xl p-6 space-y-5">
          <h3 className="text-base font-semibold text-white font-display border-b border-blue-400/15 pb-3">
            Member Details
          </h3>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
            <div>
              <dt className="text-xs text-slate-400">Full Name</dt>
              <dd className="text-slate-100 font-medium mt-0.5">{member.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Member ID</dt>
              <dd className="text-cyan-300 font-mono mt-0.5">{member.memberId}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">WhatsApp / Mobile Number</dt>
              <dd className="text-slate-100 font-mono mt-0.5">{member.phone}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Monthly Membership Fee</dt>
              <dd className="text-emerald-400 font-mono tabular-nums font-semibold mt-0.5">
                {formatPKR(member.monthlyFee)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Membership Start Date</dt>
              <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
                {formatDisplayDate(member.startDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Membership Renewal Date</dt>
              <dd className="text-slate-100 font-mono tabular-nums mt-0.5">
                {formatDisplayDate(member.renewalDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Language</dt>
              <dd className="text-slate-100 font-medium mt-0.5">
                {member.language || 'English'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Door Access Setup</dt>
              <dd className={`font-semibold mt-0.5 ${member.doorAccess === 'Not Yet' ? 'text-red-400' : 'text-sky-300'}`}>
                {member.doorAccess || 'Face ID'}
                {member.doorAccess === 'Not Yet' ? ' — Please Setup Face ID' : ''}
              </dd>
            </div>
            {member.profilePicture && (
              <div>
                <dt className="text-xs text-slate-400">Profile Photo</dt>
                <dd className="mt-1">
                  <button
                    type="button"
                    onClick={() => setProfilePhotoOpen(true)}
                    className="cursor-pointer rounded-full overflow-hidden border border-blue-400/40 hover:border-sky-300 transition-colors"
                    title="Click to view profile photo"
                  >
                    <img
                      src={member.profilePicture}
                      alt={member.fullName}
                      className="w-16 h-16 object-cover"
                    />
                  </button>
                </dd>
              </div>
            )}
            {member.note && (
              <div className="sm:col-span-2">
                <dt className="text-xs text-slate-400">Note</dt>
                <dd className="text-amber-300 mt-0.5">{member.note}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Uploaded ID Card Image */}
        <section className="lg:col-span-5 bg-[#0F172A] border border-blue-400/15 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3 border-b border-blue-400/15 pb-3">
            <h3 className="text-base font-semibold text-white font-display">
              Member ID Card Image
            </h3>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-cyan-400 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/25 rounded-lg cursor-pointer transition-colors">
              {uploadingCard ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Upload className="w-3.5 h-3.5" />
              )}
              <span>{cardImageUrl ? 'Replace ID Card' : 'Upload ID Card'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                disabled={uploadingCard}
                onChange={(e) => handleQuickUploadCard(e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="flex-1 flex items-center justify-center rounded-xl bg-[#090F1D] border border-white/8 overflow-hidden min-h-[220px] relative">
            {loadingCard ? (
              <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
            ) : cardImageUrl ? (
              <>
                <img
                  src={cardImageUrl}
                  alt={`${member.fullName} ID Card`}
                  className="w-full h-full max-h-72 object-contain"
                />
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-black/75 hover:bg-black border border-white/15 rounded-lg cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Full View</span>
                </button>
              </>
            ) : (
              <div className="p-6 text-center space-y-2">
                <CreditCard className="w-8 h-8 text-gray-600 mx-auto" />
                <p className="text-sm text-slate-400">No ID card uploaded yet</p>
                <p className="text-xs text-slate-400">
                  Use &ldquo;Upload ID Card&rdquo; above to attach an ID card image.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Individual Member Monthly Attendance Calendar (Hidden for Expired members) */}
      {effectiveStatus !== 'Expired' && (
        <MemberAttendanceCalendar
          memberId={member.memberId}
          memberName={member.fullName}
          adminUid={adminUid}
          onNotify={onNotify}
        />
      )}

      {/* Lightbox for Full Profile Photo */}
      {profilePhotoOpen && member.profilePicture && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setProfilePhotoOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setProfilePhotoOpen(false)}
            className="absolute top-4 right-4 p-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close profile photo"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={member.profilePicture}
            alt={member.fullName}
            className="w-[min(92vw,520px)] max-h-[85vh] object-contain rounded-2xl border border-blue-400/30 shadow-2xl bg-[#060B18]"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Fullscreen Lightbox for ID Card */}
      {lightboxOpen && cardImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2.5 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="Close full image view"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={cardImageUrl}
            alt={`${member.fullName} ID Card Full Size`}
            className="max-w-full max-h-[88vh] object-contain rounded-xl border border-white/15"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}
