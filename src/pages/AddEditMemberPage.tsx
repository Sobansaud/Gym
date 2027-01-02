import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ImagePlus,
  Loader2,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  addMonthsToDateStr,
  calculateStatusFromRenewal,
  getTodayStr,
} from '../lib/dateUtils';
import { compressIdCardImage, compressProfilePicture } from '../lib/imageUtils';
import {
  createMember,
  getMemberCard,
  suggestNextMemberId,
  updateMember,
  validateMemberInput,
} from '../services/gymService';
import { DoorAccessMethod, Member, MemberFormInput, MemberLanguage, MembershipStatus } from '../types/gym';

interface AddEditMemberPageProps {
  mode: 'add' | 'edit';
  existingMembers: Member[];
  memberToEdit?: Member | null;
  defaultMonthlyFee: number;
  adminUid: string;
  onSaved: (memberId: string) => void;
  onCancel: () => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message?: string) => void;
}

export function AddEditMemberPage({
  mode,
  existingMembers,
  memberToEdit,
  defaultMonthlyFee,
  adminUid,
  onSaved,
  onCancel,
  onNotify,
}: AddEditMemberPageProps) {
  const today = getTodayStr();
  const [memberId, setMemberId] = useState<string>(() =>
    mode === 'edit' && memberToEdit ? memberToEdit.memberId : suggestNextMemberId(existingMembers)
  );
  const [fullName, setFullName] = useState<string>(memberToEdit?.fullName || '');
  const [phone, setPhone] = useState<string>(memberToEdit?.phone || '');
  const [address, setAddress] = useState<string>(memberToEdit?.address || '');
  const [monthlyFee, setMonthlyFee] = useState<string>(
    memberToEdit ? String(memberToEdit.monthlyFee) : String(defaultMonthlyFee || 110)
  );
  const [registrationFee, setRegistrationFee] = useState<string>(
    memberToEdit ? String(memberToEdit.registrationFee ?? 0) : ''
  );
  const [discountAmount, setDiscountAmount] = useState<string>(
    memberToEdit ? String(memberToEdit.discountPercent ?? 0) : ''
  );
  const [profilePicture, setProfilePicture] = useState<string>(
    memberToEdit?.profilePicture || ''
  );
  const [receiptDataUrl, setReceiptDataUrl] = useState<string>(
    memberToEdit?.receiptDataUrl || ''
  );
  const [note, setNote] = useState<string>(memberToEdit?.note || '');
  const [language, setLanguage] = useState<MemberLanguage>(memberToEdit?.language || 'English');
  const [doorAccess, setDoorAccess] = useState<DoorAccessMethod>(memberToEdit?.doorAccess || 'Face ID');
  const [paymentMethod, setPaymentMethod] = useState<'Cash' | 'Scan' | 'None'>('Cash');
  const [startDate, setStartDate] = useState<string>(memberToEdit?.startDate || today);
  const [durationMonths, setDurationMonths] = useState<number>(1);
  const [renewalDate, setRenewalDate] = useState<string>(
    memberToEdit?.renewalDate || addMonthsToDateStr(today, 1)
  );
  const [status, setStatus] = useState<MembershipStatus>(memberToEdit?.status || 'Active');

  const parsedMonthlyFee = Math.max(0, Math.round(Number(monthlyFee) || 0));
  const parsedRegFee = Math.max(0, Math.round(Number(registrationFee) || 0));
  const parsedDiscountAmt = Math.max(0, Math.round(Number(discountAmount) || 0));
  const discountedFirstMonth = Math.max(0, parsedMonthlyFee * durationMonths - parsedDiscountAmt);
  const firstMonthTotal = discountedFirstMonth + parsedRegFee;

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [newImageDataUrl, setNewImageDataUrl] = useState<string | null>(null);
  const [newThumbDataUrl, setNewThumbDataUrl] = useState<string | null>(null);
  const [newMimeType, setNewMimeType] = useState<string | null>(null);
  const [removeIdCard, setRemoveIdCard] = useState<boolean>(false);

  const [imageProcessing, setImageProcessing] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (mode === 'edit' && memberToEdit?.hasIdCard) {
      getMemberCard(memberToEdit.memberId)
        .then((card) => {
          if (active && card?.imageDataUrl) {
            setPreviewUrl(card.imageDataUrl);
          } else if (active && memberToEdit.idCardThumb) {
            setPreviewUrl(memberToEdit.idCardThumb);
          }
        })
        .catch(() => {
          if (active && memberToEdit.idCardThumb) {
            setPreviewUrl(memberToEdit.idCardThumb);
          }
        });
    }
    return () => {
      active = false;
    };
  }, [mode, memberToEdit]);

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setImageProcessing(true);
    setFormError(null);
    try {
      const compressed = await compressIdCardImage(file);
      setPreviewUrl(compressed.imageDataUrl);
      setNewImageDataUrl(compressed.imageDataUrl);
      setNewThumbDataUrl(compressed.thumbDataUrl);
      setNewMimeType(compressed.mimeType);
      setRemoveIdCard(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process image.';
      setFormError(msg);
      onNotify('error', 'Image Upload Error', msg);
    } finally {
      setImageProcessing(false);
    }
  };

  const handleRemoveImage = () => {
    setPreviewUrl(null);
    setNewImageDataUrl(null);
    setNewThumbDataUrl(null);
    setNewMimeType(null);
    setRemoveIdCard(true);
  };

  const handleStartDateChange = (nextStart: string) => {
    const resolvedStart = nextStart || today;
    setStartDate(resolvedStart);
    const nextRenewal = addMonthsToDateStr(resolvedStart, durationMonths);
    setRenewalDate(nextRenewal);
    if (status !== 'Inactive') {
      setStatus(calculateStatusFromRenewal(nextRenewal));
    }
  };

  const handleDurationChange = (months: number) => {
    setDurationMonths(months);
    const baseStart = startDate || today;
    const nextRenewal = addMonthsToDateStr(baseStart, months);
    setRenewalDate(nextRenewal);
    if (status !== 'Inactive') {
      setStatus(calculateStatusFromRenewal(nextRenewal));
    }
  };

  const handleRenewalDateChange = (nextRenewal: string) => {
    setRenewalDate(nextRenewal);
    if (nextRenewal && status !== 'Inactive') {
      setStatus(calculateStatusFromRenewal(nextRenewal));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const payload: MemberFormInput = {
      memberId: memberId.trim(),
      fullName: fullName.trim(),
      phone: phone.trim(),
      address: address.trim(),
      monthlyFee: Number(monthlyFee),
      registrationFee: parsedRegFee,
      discountPercent: parsedDiscountAmt,
      profilePicture,
      receiptDataUrl,
      note: note.trim(),
      language,
      doorAccess,
      ...(mode === 'add'
        ? {
            paymentMethod,
            firstPaymentAmount: firstMonthTotal,
          }
        : {}),
      startDate: startDate || today,
      renewalDate: mode === 'edit' && memberToEdit ? renewalDate : addMonthsToDateStr(startDate || today, durationMonths),
      status,
      imageDataUrl: newImageDataUrl,
      thumbDataUrl: newThumbDataUrl,
      mimeType: newMimeType,
      removeIdCard,
    };

    const validationErr = validateMemberInput(payload);
    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    if (mode === 'add' && paymentMethod !== 'None' && !note.trim() && !receiptDataUrl) {
      setFormError('Please upload a payment receipt for Cash/Scan, or add a pending note.');
      return;
    }

    setSaving(true);
    try {
      if (mode === 'add') {
        await createMember(payload, adminUid);
        onNotify('success', 'Member Added', `${payload.fullName} (${payload.memberId}) has been saved.`);
        onSaved(payload.memberId);
      } else if (memberToEdit) {
        await updateMember(
          memberToEdit.memberId,
          payload,
          adminUid
        );
        onNotify('success', 'Member Updated', `${payload.fullName}'s details have been updated.`);
        onSaved(memberToEdit.memberId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save member.';
      setFormError(msg);
      onNotify('error', 'Save Failed', msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] border border-blue-400/15 text-slate-300 cursor-pointer"
            aria-label="Go back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-white font-display tracking-tight">
              {mode === 'add' ? 'Add New Member' : `Edit Member · ${memberToEdit?.fullName}`}
            </h2>
            <p className="text-sm text-slate-400">
              {mode === 'add'
                ? 'Register a new gym member with fee, renewal schedule, and ID card.'
                : 'Update member information, membership dates, fees, or ID card image.'}
            </p>
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#0F172A] border border-blue-400/15 rounded-xl p-6 space-y-6"
      >
        {formError && (
          <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">
            {formError}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Member ID */}
          <div>
            <label htmlFor="memberId" className="block text-xs font-medium text-slate-300 mb-1.5">
              Unique Member ID *
            </label>
            <input
              id="memberId"
              type="text"
              required
              disabled={mode === 'edit'}
              value={memberId}
              onChange={(e) => setMemberId(e.target.value)}
              placeholder="e.g. GYM-1007"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500 disabled:opacity-60"
            />
          </div>

          {/* Full Name */}
          <div>
            <label htmlFor="fullName" className="block text-xs font-medium text-slate-300 mb-1.5">
              Full Name *
            </label>
            <input
              id="fullName"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Enter name"
              className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Phone / WhatsApp */}
          <div>
            <label htmlFor="phone" className="block text-xs font-medium text-slate-300 mb-1.5">
              WhatsApp Number * <span className="text-zinc-500">(Include country code, e.g. 6011-1235678)</span>
            </label>
            <input
              id="phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="011-1235678"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Monthly Fee */}
          <div>
            <label htmlFor="monthlyFee" className="block text-xs font-medium text-slate-300 mb-1.5">
              Monthly Membership Fee (RM) *
            </label>
            <input
              id="monthlyFee"
              type="number"
              required
              min={0}
              max={500000}
              value={monthlyFee}
              onChange={(e) => setMonthlyFee(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* Optional Registration Fee (First Month Only) */}
          <div>
            <label htmlFor="registrationFee" className="block text-xs font-medium text-slate-300 mb-1.5">
              Registration Fee (RM) <span className="text-zinc-500">(Optional, 1st month only)</span>
            </label>
            <input
              id="registrationFee"
              type="number"
              min={0}
              max={500000}
              value={registrationFee}
              onChange={(e) => setRegistrationFee(e.target.value)}
              placeholder="0"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* Optional First-Month Discount (Amount in RM) */}
          <div>
            <label htmlFor="discountAmount" className="block text-xs font-medium text-slate-300 mb-1.5">
              First-Month Discount (RM) <span className="text-zinc-500">(Optional, amount in RM)</span>
            </label>
            <input
              id="discountAmount"
              type="number"
              min={0}
              max={500000}
              value={discountAmount}
              onChange={(e) => setDiscountAmount(e.target.value)}
              placeholder="0 (e.g. 20 or 50)"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* Optional Note (syncs with Pending Payment) */}
          <div>
            <label htmlFor="memberNote" className="block text-xs font-medium text-slate-300 mb-1.5">
              Note / Pending Balance <span className="text-zinc-500">(Optional, syncs to Pending Payment)</span>
            </label>
            <input
              id="memberNote"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. 50 RM pending"
              className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* Optional Start Date */}
          <div>
            <label htmlFor="startDate" className="block text-xs font-medium text-slate-300 mb-1.5">
              Start Date <span className="text-zinc-500">(Optional, auto-sets renewal)</span>
            </label>
            <input
              id="startDate"
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* Optional Duration (Months) */}
          <div>
            <label htmlFor="durationMonths" className="block text-xs font-medium text-slate-300 mb-1.5">
              Membership Duration <span className="text-zinc-500">(Optional, sets renewal date)</span>
            </label>
            <select
              id="durationMonths"
              value={durationMonths}
              onChange={(e) => handleDurationChange(Number(e.target.value))}
              className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            >
              <option value={1}>1 Month</option>
              <option value={3}>3 Months</option>
              <option value={6}>6 Months</option>
              <option value={12}>12 Months</option>
            </select>
          </div>

          {/* Language */}
          <div>
            <label htmlFor="memberLanguage" className="block text-xs font-medium text-slate-300 mb-1.5">
              Language
            </label>
            <select
              id="memberLanguage"
              value={language}
              onChange={(e) => setLanguage(e.target.value as MemberLanguage)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            >
              <option value="English">English</option>
              <option value="Chinese">Chinese</option>
              <option value="Burmese">Burmese</option>
              <option value="Malay">Malay</option>
            </select>
          </div>

          {/* Door Access Setup */}
          <div>
            <label htmlFor="doorAccess" className="block text-xs font-medium text-slate-300 mb-1.5">
              Door Access Setup
            </label>
            <select
              id="doorAccess"
              value={doorAccess}
              onChange={(e) => setDoorAccess(e.target.value as DoorAccessMethod)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            >
              <option value="Face ID">Face ID</option>
              <option value="Fingerprint">Fingerprint</option>
              <option value="Password">Password</option>
              <option value="Not Yet">Not Yet</option>
            </select>
          </div>

          {/* Payment Method (Add mode only — syncs to Today's Member Cash / Scan) */}
          {mode === 'add' && (
            <div>
              <label htmlFor="newMemberPayMethod" className="block text-xs font-medium text-slate-300 mb-1.5">
                Payment Method <span className="text-zinc-500">(Syncs to Today&apos;s Payments)</span>
              </label>
              <select
                id="newMemberPayMethod"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as 'Cash' | 'Scan' | 'None')}
                className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
              >
                <option value="Cash">Cash</option>
                <option value="Scan">Scan</option>
                <option value="None">Not Paid Yet</option>
              </select>
            </div>
          )}

          {/* Optional Member Profile Picture */}
          <div className="md:col-span-2 flex flex-wrap items-center gap-4 p-3.5 rounded-xl bg-[#090F1D] border border-blue-400/15">
            {profilePicture ? (
              <img
                src={profilePicture}
                alt="Member profile"
                className="w-14 h-14 rounded-full object-cover border border-blue-400/40 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-xs text-slate-400 shrink-0">
                Photo
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white">Member Profile Picture (Optional)</p>
              <p className="text-[11px] text-slate-400">Upload a photo of the member for easy identification.</p>
            </div>
            <div className="flex items-center gap-2">
              {profilePicture && (
                <button
                  type="button"
                  onClick={() => setProfilePicture('')}
                  className="px-3 py-1.5 text-xs text-red-300 border border-red-500/25 rounded-lg cursor-pointer"
                >
                  Remove
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{profilePicture ? 'Change Photo' : 'Upload Photo'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const crispPhoto = await compressProfilePicture(f);
                      setProfilePicture(crispPhoto);
                    } catch {
                      onNotify('error', 'Photo Error', 'Failed to process profile picture.');
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {/* Optional Receipt Upload (Shows in New Member tab) */}
          <div className="md:col-span-2 flex flex-wrap items-center gap-4 p-3.5 rounded-xl bg-[#090F1D] border border-blue-400/15">
            {receiptDataUrl ? (
              <img
                src={receiptDataUrl}
                alt="Member receipt"
                className="w-14 h-14 rounded-lg object-cover border border-sky-400/40 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                Receipt
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-white">Add Receipt (Optional)</p>
              <p className="text-[11px] text-slate-400">
                For New / Rejoin members, this receipt will appear under the New Member tab.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {receiptDataUrl && (
                <button
                  type="button"
                  onClick={() => setReceiptDataUrl('')}
                  className="px-3 py-1.5 text-xs text-red-300 border border-red-500/25 rounded-lg cursor-pointer"
                >
                  Remove
                </button>
              )}
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 rounded-lg cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>{receiptDataUrl ? 'Change Receipt' : 'Add Receipt'}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const compressed = await compressIdCardImage(f);
                      setReceiptDataUrl(compressed.imageDataUrl);
                    } catch {
                      onNotify('error', 'Receipt Error', 'Failed to process receipt image.');
                    }
                  }}
                />
              </label>
            </div>
          </div>
        </div>

        {/* First Month vs Next Month Fee Summary */}
        <div className="p-4 rounded-xl bg-[#060B18] border border-blue-400/15 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <p className="text-zinc-400">
              {durationMonths === 1 ? '1st Month' : `${durationMonths} Months`} Total (Fee − {parsedDiscountAmt} RM + {parsedRegFee} RM Reg)
            </p>
            <p className="text-base font-bold font-mono text-emerald-400 mt-0.5">
              {firstMonthTotal.toLocaleString('en-US')} RM
            </p>
          </div>
          <div>
            <p className="text-zinc-400">Next Monthly Renewal Fee</p>
            <p className="text-base font-bold font-mono text-white mt-0.5">
              {parsedMonthlyFee.toLocaleString('en-US')} RM
            </p>
          </div>
          <div>
            <p className="text-zinc-400">Renewal Date ({durationMonths} {durationMonths === 1 ? 'Month' : 'Months'})</p>
            <p className="text-base font-bold font-mono text-zinc-200 mt-0.5">
              {renewalDate}
            </p>
          </div>
        </div>

        {/* Member ID Card Image Upload */}
        <div className="pt-2 border-t border-blue-400/15 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-white">Member ID Card Image</p>
              <p className="text-xs text-slate-400">
                Upload CNIC, gym pass, or member photo ID. Automatically compressed for fast cloud storage.
              </p>
            </div>
            {previewUrl && (
              <button
                type="button"
                onClick={handleRemoveImage}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-400 hover:bg-red-500/10 border border-red-500/25 rounded-lg transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Remove Image</span>
              </button>
            )}
          </div>

          {previewUrl ? (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl bg-[#090F1D] border border-blue-400/15">
              <img
                src={previewUrl}
                alt="Member ID Card Preview"
                className="w-full sm:w-64 h-40 object-cover rounded-lg border border-blue-400/15"
              />
              <div className="space-y-2">
                <p className="text-xs text-emerald-400 font-medium">ID card image ready</p>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-200 bg-[#1E293B] hover:bg-[#273549] border border-blue-400/15 rounded-lg cursor-pointer transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Replace Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleFileChange(e.target.files?.[0])}
                  />
                </label>
              </div>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center gap-2 p-8 rounded-xl border border-dashed border-white/20 bg-[#090F1D] hover:border-cyan-500/60 transition-colors cursor-pointer">
              {imageProcessing ? (
                <>
                  <Loader2 className="w-7 h-7 text-cyan-400 animate-spin" />
                  <span className="text-xs text-slate-400">Compressing ID card image...</span>
                </>
              ) : (
                <>
                  <ImagePlus className="w-7 h-7 text-slate-400" />
                  <span className="text-sm font-medium text-slate-200">
                    Click to upload Member ID Card Image
                  </span>
                  <span className="text-xs text-slate-400">JPG, PNG, or WebP</span>
                </>
              )}
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </label>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3 pt-4 border-t border-blue-400/15">
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            className="px-4 py-2.5 text-sm font-medium text-slate-300 bg-[#1E293B] hover:bg-[#242832] border border-blue-400/15 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || imageProcessing}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-blue-600 to-sky-500 hover:from-blue-500 hover:to-sky-400 shadow-md shadow-blue-600/25 rounded-lg transition-all disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{mode === 'add' ? 'Save Member' : 'Update Member'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
