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
import { compressIdCardImage } from '../lib/imageUtils';
import {
  createMember,
  getMemberCard,
  suggestNextMemberId,
  updateMember,
  validateMemberInput,
} from '../services/gymService';
import { Member, MemberFormInput, MembershipStatus } from '../types/gym';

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
    memberToEdit ? String(memberToEdit.monthlyFee) : String(defaultMonthlyFee || 4500)
  );
  const [registrationFee, setRegistrationFee] = useState<string>(
    memberToEdit ? String(memberToEdit.registrationFee ?? 0) : ''
  );
  const [discountPercent, setDiscountPercent] = useState<string>(
    memberToEdit ? String(memberToEdit.discountPercent ?? 0) : ''
  );
  const [startDate, setStartDate] = useState<string>(memberToEdit?.startDate || today);
  const [renewalDate, setRenewalDate] = useState<string>(
    memberToEdit?.renewalDate || addMonthsToDateStr(today, 1)
  );
  const [status, setStatus] = useState<MembershipStatus>(memberToEdit?.status || 'Active');

  const parsedMonthlyFee = Math.max(0, Math.round(Number(monthlyFee) || 0));
  const parsedRegFee = Math.max(0, Math.round(Number(registrationFee) || 0));
  const parsedDiscount = Math.min(100, Math.max(0, Math.round(Number(discountPercent) || 0)));
  const discountedFirstMonth = Math.max(
    0,
    Math.round(parsedMonthlyFee * (1 - parsedDiscount / 100))
  );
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
    const nextRenewal = addMonthsToDateStr(resolvedStart, 1);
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
      discountPercent: parsedDiscount,
      startDate: startDate || today,
      renewalDate: addMonthsToDateStr(startDate || today, 1),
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
              placeholder="e.g. Ahmed Hassan"
              className="w-full px-3.5 py-2.5 text-sm bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:border-cyan-500"
            />
          </div>

          {/* Phone / WhatsApp */}
          <div>
            <label htmlFor="phone" className="block text-xs font-medium text-slate-300 mb-1.5">
              Mobile / WhatsApp Number *
            </label>
            <input
              id="phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0300-1234567"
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

          {/* Optional First-Month Discount (%) */}
          <div>
            <label htmlFor="discountPercent" className="block text-xs font-medium text-slate-300 mb-1.5">
              First-Month Discount (%) <span className="text-zinc-500">(Optional, 1st month only)</span>
            </label>
            <input
              id="discountPercent"
              type="number"
              min={0}
              max={100}
              value={discountPercent}
              onChange={(e) => setDiscountPercent(e.target.value)}
              placeholder="0 (e.g. 10 or 20)"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#090F1D] border border-blue-400/15 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-blue-400"
            />
          </div>

          {/* Optional Start Date */}
          <div>
            <label htmlFor="startDate" className="block text-xs font-medium text-slate-300 mb-1.5">
              Start Date <span className="text-zinc-500">(Optional, auto-sets next month renewal)</span>
            </label>
            <input
              id="startDate"
              type="date"
              value={startDate}
              onChange={(e) => handleStartDateChange(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#090F1D] border border-blue-400/15 rounded-lg text-white focus:outline-none focus:border-blue-400"
            />
          </div>
        </div>

        {/* First Month vs Next Month Fee Summary */}
        <div className="p-4 rounded-xl bg-[#060B18] border border-blue-400/15 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div>
            <p className="text-zinc-400">1st Month Total (Fee − {parsedDiscount}% + {parsedRegFee} RM Reg)</p>
            <p className="text-base font-bold font-mono text-emerald-400 mt-0.5">
              {firstMonthTotal.toLocaleString('en-US')} RM
            </p>
          </div>
          <div>
            <p className="text-zinc-400">Next Month Renewal Fee</p>
            <p className="text-base font-bold font-mono text-white mt-0.5">
              {parsedMonthlyFee.toLocaleString('en-US')} RM
            </p>
          </div>
          <div>
            <p className="text-zinc-400">Next Month Renewal Date</p>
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
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-cyan-500 hover:bg-cyan-600 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>{mode === 'add' ? 'Save Member' : 'Update Member'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
