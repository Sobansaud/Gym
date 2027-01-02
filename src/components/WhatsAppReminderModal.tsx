import { useEffect, useState } from 'react';
import { Globe, MessageCircle, Send, X } from 'lucide-react';
import {
  formatWhatsAppPhone,
  getDaysUntil,
  getMemberDisplayName,
  getTodayStr,
  markWhatsAppSent,
} from '../lib/dateUtils';
import { Member } from '../types/gym';

export type ReminderLanguage = 'en' | 'zh' | 'ms' | 'my';
export type ReminderContext = 'tomorrow' | 'today' | 'past-due' | 'unpaid';

interface WhatsAppReminderModalProps {
  member: Member | null;
  context: ReminderContext;
  onClose: () => void;
  onSent: (memberId: string) => void;
}

const LANGUAGES: { id: ReminderLanguage; label: string; native: string }[] = [
  { id: 'en', label: 'English', native: 'English' },
  { id: 'zh', label: 'Chinese', native: '中文' },
  { id: 'ms', label: 'Malay', native: 'Bahasa Melayu' },
  { id: 'my', label: 'Burmese', native: 'မြန်မာ' },
];

type DayStage = 'tomorrow' | 'today' | 'overdue-1' | 'overdue-2' | 'overdue-3' | 'overdue-custom' | 'unpaid';

function resolveDayStage(member: Member, context: ReminderContext): { stage: DayStage; overdueDays: number } {
  const todayStr = getTodayStr();
  const diff = getDaysUntil(member.renewalDate, todayStr);
  const overdueDays = diff < 0 ? Math.abs(diff) : 0;

  if (context === 'tomorrow' || diff === 1) {
    return { stage: 'tomorrow', overdueDays: 0 };
  }
  if (context === 'today' || diff === 0) {
    return { stage: 'today', overdueDays: 0 };
  }
  if (diff < 0) {
    if (overdueDays === 1) return { stage: 'overdue-1', overdueDays };
    if (overdueDays === 2) return { stage: 'overdue-2', overdueDays };
    if (overdueDays === 3) return { stage: 'overdue-3', overdueDays };
    return { stage: 'overdue-custom', overdueDays };
  }
  return { stage: 'unpaid', overdueDays: 0 };
}

function buildLocalizedTemplate(
  name: string,
  stage: DayStage,
  lang: ReminderLanguage
): string {
  if (lang === 'en') {
    if (stage === 'tomorrow') {
      return `Hello ${name},\n\nJust a gentle reminder that your monthly gym membership fee is due tomorrow.\n\nThank you for being a valued member of our gym! 🙏🏻`;
    }
    if (stage === 'today') {
      return `Hello ${name},\n\nHope you’re doing well! 😊\n\nJust a gentle reminder that your monthly gym membership fee is due today.\n\nKindly arrange your payment at your convenience.\n\nThank you for being a valued member of our gym! 🙏🏻`;
    }
    if (stage === 'overdue-1') {
      return `Hello ${name},\n\nHope you’re doing well! 😊\n\nJust a gentle reminder that your monthly gym membership fee was due yesterday.\n\nKindly arrange your payment when convenient today.\n\nThank you for being a valued member of our gym! 🙏🏻`;
    }
    if (stage === 'overdue-2') {
      return `Hello ${name},\n\nHope you’re doing well! 😊\n\nJust a friendly reminder that your monthly gym membership fee was due two days ago and is still pending.\n\nKindly arrange your payment as soon as possible.\n\nThank you for being a valued member of our gym! 🙏🏻`;
    }
    if (stage === 'overdue-3') {
      return `Hello ${name},\n\nHope you’re doing well! 😊\n\nThis is a gentle reminder that your monthly gym membership fee is now three days overdue.\n\nKindly arrange your payment today.\n\nThank you for being a valued member of our gym! 🙏🏻`;
    }
    return `Hello ${name},\n\nHope you’re doing well! 😊\n\nJust a gentle reminder that your monthly gym membership fee is currently pending.\n\nKindly arrange your payment at your earliest convenience.\n\nThank you for being a valued member of our gym! 🙏🏻`;
  }

  if (lang === 'zh') {
    if (stage === 'tomorrow') {
      return `您好 ${name}，\n\n温馨提醒：您的健身房月费将于明天到期。\n\n感谢您成为我们健身房的尊贵会员！🙏🏻`;
    }
    if (stage === 'today') {
      return `您好 ${name}，\n\n祝您一切顺利！😊\n\n温馨提醒：您的健身房月费今天到期。\n\n请您方便时安排付款。\n\n感谢您成为我们健身房的尊贵会员！🙏🏻`;
    }
    if (stage === 'overdue-1') {
      return `您好 ${name}，\n\n祝您一切顺利！😊\n\n温馨提醒：您的健身房月费已于昨天到期。\n\n请您今天方便时安排付款。\n\n感谢您成为我们健身房的尊贵会员！🙏🏻`;
    }
    if (stage === 'overdue-2') {
      return `您好 ${name}，\n\n祝您一切顺利！😊\n\n友好提醒：您的健身房月费两天前已到期，目前仍未支付。\n\n请您尽快安排付款。\n\n感谢您成为我们健身房的尊贵会员！🙏🏻`;
    }
    if (stage === 'overdue-3') {
      return `您好 ${name}，\n\n祝您一切顺利！😊\n\n温馨提醒：您的健身房月费目前已逾期三天。\n\n请您今天安排付款。\n\n感谢您成为我们健身房的尊贵会员！🙏🏻`;
    }
    return `您好 ${name}，\n\n祝您一切顺利！😊\n\n温馨提醒：您的健身房月费目前尚未支付。\n\n请您方便时尽快安排付款。\n\n感谢您成为我们健身房的尊贵会员！🙏🏻`;
  }

  if (lang === 'ms') {
    if (stage === 'tomorrow') {
      return `Hello ${name},\n\nSekadar peringatan mesra bahawa yuran keahlian gim bulanan anda akan tamat esok.\n\nTerima kasih kerana menjadi ahli gim kami yang dihargai! 🙏🏻`;
    }
    if (stage === 'today') {
      return `Hello ${name},\n\nSemoga anda sihat selalu! 😊\n\nSekadar peringatan mesra bahawa yuran keahlian gim bulanan anda perlu dibayar hari ini.\n\nSila buat pembayaran mengikut keselesaan anda.\n\nTerima kasih kerana menjadi ahli gim kami yang dihargai! 🙏🏻`;
    }
    if (stage === 'overdue-1') {
      return `Hello ${name},\n\nSemoga anda sihat selalu! 😊\n\nSekadar peringatan mesra bahawa yuran keahlian gim bulanan anda telah tamat semalam.\n\nSila buat pembayaran apabila berkelapangan hari ini.\n\nTerima kasih kerana menjadi ahli gim kami yang dihargai! 🙏🏻`;
    }
    if (stage === 'overdue-2') {
      return `Hello ${name},\n\nSemoga anda sihat selalu! 😊\n\nPeringatan mesra bahawa yuran keahlian gim bulanan anda telah tamat dua hari lalu dan masih belum dijelaskan.\n\nSila buat pembayaran secepat mungkin.\n\nTerima kasih kerana menjadi ahli gim kami yang dihargai! 🙏🏻`;
    }
    if (stage === 'overdue-3') {
      return `Hello ${name},\n\nSemoga anda sihat selalu! 😊\n\nIni adalah peringatan mesra bahawa yuran keahlian gim bulanan anda kini lewat tiga hari.\n\nSila jelaskan pembayaran anda hari ini.\n\nTerima kasih kerana menjadi ahli gim kami yang dihargai! 🙏🏻`;
    }
    return `Hello ${name},\n\nSemoga anda sihat selalu! 😊\n\nSekadar peringatan mesra bahawa yuran keahlian gim bulanan anda masih belum dijelaskan.\n\nSila buat pembayaran secepat mungkin.\n\nTerima kasih kerana menjadi ahli gim kami yang dihargai! 🙏🏻`;
  }

  // Burmese ('my')
  if (stage === 'tomorrow') {
    return `မင်္ဂလာပါ ${name}၊\n\nသင်၏ လစဉ် Gym အသင်းဝင်ကြေးသည် မနက်ဖြန်တွင် ပြည့်မြောက်မည်ဖြစ်ကြောင်း နွေးထွေးစွာ သတိပေးအပ်ပါသည်။\n\nကျွန်ုပ်တို့ Gym ၏ တန်ဖိုးရှိသော အသင်းဝင်ဖြစ်သည့်အတွက် ကျေးဇူးတင်ပါသည်! 🙏🏻`;
  }
  if (stage === 'today') {
    return `မင်္ဂလာပါ ${name}၊\n\nနေကောင်းကျန်းမာပါစေ! 😊\n\nသင်၏ လစဉ် Gym အသင်းဝင်ကြေးသည် ယနေ့ ပေးသွင်းရမည်ဖြစ်ကြောင်း သတိပေးအပ်ပါသည်။\n\nအဆင်ပြေသည့်အချိန်တွင် ပေးသွင်းပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်။\n\nကျွန်ုပ်တို့ Gym ၏ တန်ဖိုးရှိသော အသင်းဝင်ဖြစ်သည့်အတွက် ကျေးဇူးတင်ပါသည်! 🙏🏻`;
  }
  if (stage === 'overdue-1') {
    return `မင်္ဂလာပါ ${name}၊\n\nနေကောင်းကျန်းမာပါစေ! 😊\n\nသင်၏ လစဉ် Gym အသင်းဝင်ကြေးသည် မနေ့က ပြည့်မြောက်ခဲ့ပြီးဖြစ်ကြောင်း သတိပေးအပ်ပါသည်။\n\nယနေ့ အဆင်ပြေသည့်အချိန်တွင် ပေးသွင်းပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်။\n\nကျွန်ုပ်တို့ Gym ၏ တန်ဖိုးရှိသော အသင်းဝင်ဖြစ်သည့်အတွက် ကျေးဇူးတင်ပါသည်! 🙏🏻`;
  }
  if (stage === 'overdue-2') {
    return `မင်္ဂလာပါ ${name}၊\n\nနေကောင်းကျန်းမာပါစေ! 😊\n\nသင်၏ လစဉ် Gym အသင်းဝင်ကြေးသည် လွန်ခဲ့သော နှစ်ရက်ကတည်းက ပြည့်မြောက်ခဲ့ပြီး ပေးသွင်းရန် ကျန်ရှိနေသေးကြောင်း သတိပေးအပ်ပါသည်။\n\nကျေးဇူးပြု၍ အမြန်ဆုံး ပေးသွင်းပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်။\n\nကျွန်ုပ်တို့ Gym ၏ တန်ဖိုးရှိသော အသင်းဝင်ဖြစ်သည့်အတွက် ကျေးဇူးတင်ပါသည်! 🙏🏻`;
  }
  if (stage === 'overdue-3') {
    return `မင်္ဂလာပါ ${name}၊\n\nနေကောင်းကျန်းမာပါစေ! 😊\n\nသင်၏ လစဉ် Gym အသင်းဝင်ကြေးသည် ယခုအခါ သုံးရက် ကျော်လွန်နေပြီဖြစ်ကြောင်း သတိပေးအပ်ပါသည်။\n\nကျေးဇူးပြု၍ ယနေ့ ပေးသွင်းပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်။\n\nကျွန်ုပ်တို့ Gym ၏ တန်ဖိုးရှိသော အသင်းဝင်ဖြစ်သည့်အတွက် ကျေးဇူးတင်ပါသည်! 🙏🏻`;
  }
  return `မင်္ဂလာပါ ${name}၊\n\nနေကောင်းကျန်းမာပါစေ! 😊\n\nသင်၏ လစဉ် Gym အသင်းဝင်ကြေး ပေးသွင်းရန် ကျန်ရှိနေကြောင်း သတိပေးအပ်ပါသည်။\n\nအဆင်ပြေသည့်အချိန်တွင် ပေးသွင်းပေးပါရန် မေတ္တာရပ်ခံအပ်ပါသည်။\n\nကျွန်ုပ်တို့ Gym ၏ တန်ဖိုးရှိသော အသင်းဝင်ဖြစ်သည့်အတွက် ကျေးဇူးတင်ပါသည်! 🙏🏻`;
}

export function WhatsAppReminderModal({
  member,
  context,
  onClose,
  onSent,
}: WhatsAppReminderModalProps) {
  const [customMessage, setCustomMessage] = useState('');
  const [selectedLang, setSelectedLang] = useState<ReminderLanguage>('en');

  const resolved = member ? resolveDayStage(member, context) : null;
  const isCustomOverdue = resolved?.stage === 'overdue-custom';

  useEffect(() => {
    if (!member || !resolved) return;
    setSelectedLang('en');
    if (resolved.stage === 'overdue-custom') {
      const displayName = getMemberDisplayName(member.fullName, member.startDate);
      setCustomMessage(
        `Hello ${displayName},\n\nHope you’re doing well! 😊\n\nYour monthly gym membership fee is ${resolved.overdueDays} days overdue.\n\nKindly arrange your payment as soon as possible.\n\nThank you for being a valued member of our gym! 🙏🏻`
      );
    } else {
      setCustomMessage('');
    }
  }, [member?.memberId, resolved?.stage, resolved?.overdueDays]);

  if (!member || !resolved) return null;

  const openWhatsAppWithText = (text: string) => {
    const waPhone = formatWhatsAppPhone(member.phone);
    const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
    markWhatsAppSent(member.memberId);
    onSent(member.memberId);
    window.open(url, '_blank', 'noopener,noreferrer');
    onClose();
  };

  const handleLanguagePick = (lang: ReminderLanguage) => {
    const displayName = getMemberDisplayName(member.fullName, member.startDate);
    if (isCustomOverdue) {
      setSelectedLang(lang);
      const translated = buildLocalizedTemplate(displayName, 'overdue-3', lang);
      setCustomMessage(translated);
      return;
    }
    const text = buildLocalizedTemplate(displayName, resolved.stage, lang);
    openWhatsAppWithText(text);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg gym-card rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
              <MessageCircle className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white font-display">
                {isCustomOverdue
                  ? `Custom WhatsApp Message (${resolved.overdueDays} Days Overdue)`
                  : 'Select WhatsApp Language'}
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                {getMemberDisplayName(member.fullName, member.startDate)} · <span className="font-mono">{member.phone}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-zinc-400 hover:text-white rounded-lg cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Language Options */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-zinc-400 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5" />
            <span>
              {isCustomOverdue
                ? 'Choose a language template or type your own message below:'
                : 'Click a language to open WhatsApp with the converted message:'}
            </span>
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {LANGUAGES.map((lang) => {
              const active = isCustomOverdue && selectedLang === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => handleLanguagePick(lang.id)}
                  className={`px-3 py-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'bg-emerald-500/20 border-emerald-400 text-white'
                      : 'bg-[#0D0F14] border-white/10 hover:border-emerald-400/50 hover:bg-emerald-500/10 text-zinc-200'
                  }`}
                >
                  <span className="block text-xs font-bold">{lang.label}</span>
                  <span className="block text-[11px] text-zinc-400 mt-0.5">{lang.native}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom Message Box when > 3 days overdue */}
        {isCustomOverdue && (
          <div className="space-y-3">
            <label htmlFor="custom-wa-msg" className="block text-xs font-medium text-zinc-300">
              Type Custom Message *
            </label>
            <textarea
              id="custom-wa-msg"
              rows={6}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              placeholder={`Type your custom message for ${member.fullName}...`}
              className="w-full px-3.5 py-2.5 text-sm bg-[#0B0C0E] border border-white/10 rounded-xl text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-400"
            />
            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium text-zinc-300 bg-[#1B1E24] hover:bg-[#252A33] border border-white/10 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!customMessage.trim()}
                onClick={() => openWhatsAppWithText(customMessage.trim())}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-zinc-950 bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send on WhatsApp</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
