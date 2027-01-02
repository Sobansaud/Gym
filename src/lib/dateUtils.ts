import { MembershipStatus } from '../types/gym';

export function toDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayStr(): string {
  return toDateStr(new Date());
}

export function getMonthKey(year: number, monthIndex0: number): string {
  return `${year}-${String(monthIndex0 + 1).padStart(2, '0')}`;
}

export function parseDateStr(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const dt = parseDateStr(dateStr);
  dt.setDate(dt.getDate() + days);
  return toDateStr(dt);
}

export function addMonthsToDateStr(dateStr: string, months: number): string {
  const dt = parseDateStr(dateStr);
  const targetDay = dt.getDate();
  dt.setMonth(dt.getMonth() + months);
  if (dt.getDate() !== targetDay) {
    dt.setDate(0);
  }
  return toDateStr(dt);
}

/**
 * Positive => days remaining until renewalDate.
 * 0 => renews today.
 * Negative => days overdue.
 */
export function getDaysUntil(dateStr: string, fromDateStr: string = getTodayStr()): number {
  const target = parseDateStr(dateStr);
  const from = parseDateStr(fromDateStr);
  const diffMs = target.getTime() - from.getTime();
  return Math.round(diffMs / (1000 * 60 * 60 * 24));
}

export function computeEffectiveStatus(
  renewalDate: string,
  storedStatus: MembershipStatus,
  todayStr: string = getTodayStr()
): MembershipStatus {
  if (storedStatus === 'Expired') return 'Expired';
  if (!renewalDate) return storedStatus;
  const days = getDaysUntil(renewalDate, todayStr);
  if (days < -5) return 'Expired';
  if (storedStatus === 'Inactive' || days < 0) return 'Inactive';
  return 'Active';
}

export function calculateStatusFromRenewal(
  renewalDate: string,
  todayStr: string = getTodayStr()
): MembershipStatus {
  const days = getDaysUntil(renewalDate, todayStr);
  if (days < -5) return 'Expired';
  if (days < 0) return 'Inactive';
  return 'Active';
}

export function isExpiringSoon(
  renewalDate: string,
  status: MembershipStatus,
  withinDays: number = 7,
  todayStr: string = getTodayStr()
): boolean {
  if (status === 'Inactive') return false;
  const days = getDaysUntil(renewalDate, todayStr);
  return days >= 0 && days <= withinDays;
}

export function formatDisplayDate(dateStr: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '—';
  const dt = parseDateStr(dateStr);
  return dt.toLocaleDateString('en-PK', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatPKR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const hasDecimals = Math.abs(safe % 1) > 0.0001;
  return `${safe.toLocaleString('en-US', hasDecimals ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined)} RM`;
}

export interface CalendarCell {
  dateStr: string | null;
  dayNumber: number | null;
  isToday: boolean;
}

export function buildMonthCalendarCells(year: number, monthIndex0: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex0, 1);
  const totalDays = new Date(year, monthIndex0 + 1, 0).getDate();
  // Monday-first grid (0 = Mon ... 6 = Sun)
  const jsWeekday = firstDay.getDay(); // 0=Sun..6=Sat
  const leadingEmpty = (jsWeekday + 6) % 7;
  const today = getTodayStr();
  const monthKey = getMonthKey(year, monthIndex0);

  const cells: CalendarCell[] = [];
  for (let i = 0; i < leadingEmpty; i++) {
    cells.push({ dateStr: null, dayNumber: null, isToday: false });
  }
  for (let d = 1; d <= totalDays; d++) {
    const dateStr = `${monthKey}-${String(d).padStart(2, '0')}`;
    cells.push({
      dateStr,
      dayNumber: d,
      isToday: dateStr === today,
    });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateStr: null, dayNumber: null, isToday: false });
  }
  return cells;
}

export function getMonthLabel(year: number, monthIndex0: number): string {
  return new Date(year, monthIndex0, 1).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  });
}

export function formatWhatsAppPhone(rawPhone: string): string {
  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  // Explicit international prefix (+ or 00): keep exact country code
  if (trimmed.startsWith('+')) return digits;
  if (digits.startsWith('00')) return digits.slice(2);
  // Malaysian local format starting with 0 (e.g. 011-14338303, 017-8845738) -> 601114338303
  if (digits.startsWith('0')) return `60${digits.slice(1)}`;
  // Already includes country code (e.g. 6011..., 92300..., 5255..., 1269...)
  return digits;
}

const WA_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function isWhatsAppOnCooldown(memberId: string): boolean {
  try {
    const raw = localStorage.getItem(`wa_sent_${memberId}`);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts)) return false;
    return Date.now() - ts < WA_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function markWhatsAppSent(memberId: string): void {
  try {
    localStorage.setItem(`wa_sent_${memberId}`, String(Date.now()));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * A member is considered "New" or "Rejoin" during the calendar month they were added
 * ONLY when their name starts with "New" or "Rejoin" (case-insensitive).
 * On the 1st day of the next month (e.g. added 25 Dec -> 1 Jan), the highlight and prefix are removed.
 */
export function isNewMemberActive(startDate: string, fullName: string, todayStr: string = getTodayStr()): boolean {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return false;
  if (todayStr.slice(0, 7) > startDate.slice(0, 7)) return false;
  return /^\s*(new|rejoin)\b/i.test(fullName);
}

/**
 * Strips leading "New " / "Rejoin " from a member's name starting the 1st of the next calendar month.
 */
export function getMemberDisplayName(fullName: string, startDate: string, todayStr: string = getTodayStr()): string {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return fullName;
  if (todayStr.slice(0, 7) > startDate.slice(0, 7)) {
    return fullName.replace(/^\s*(new|rejoin)\s+/i, '');
  }
  return fullName;
}

/**
 * Formats an ISO timestamp in Malaysia Time (Asia/Kuala_Lumpur), e.g. "02 Jan 2027, 04:25 pm MYT".
 */
export function formatMalaysiaDateTime(isoStr?: string | null): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  return (
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kuala_Lumpur',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(d) + ' MYT'
  );
}
