import {
  AttendanceRecord,
  AttendanceStatus,
  ExpenseInput,
  ExpenseRecord,
  FIELD_LIMITS,
  BeverageSale,
  BeverageSaleInput,
  Member,
  MemberCard,
  MemberFormInput,
  MemberPayment,
  MemberPaymentInput,
  PendingPayment,
  REGEX_PATTERNS,
  StaffPayment,
  StaffPaymentInput,
  StockItem,
  WalkInCustomer,
  WalkInCustomerInput,
  WalkInPaymentMethod,
  WalkInPromotion,
  WalkInPromotionInput,
} from '../types/gym';

type Listener = () => void;
const memberListeners = new Set<Listener>();
const attendanceListeners = new Set<Listener>();
const walkInListeners = new Set<Listener>();
const paymentListeners = new Set<Listener>();
const beverageListeners = new Set<Listener>();
const pendingListeners = new Set<Listener>();

function emitMembersChanged() {
  memberListeners.forEach((cb) => cb());
}

function emitAttendanceChanged() {
  attendanceListeners.forEach((cb) => cb());
}

function emitWalkInsChanged() {
  walkInListeners.forEach((cb) => cb());
}

function emitPaymentsChanged() {
  paymentListeners.forEach((cb) => cb());
}

function emitBeverageChanged() {
  beverageListeners.forEach((cb) => cb());
}

function emitPendingChanged() {
  pendingListeners.forEach((cb) => cb());
}

export function cleanUserErrorMessage(message: string): string {
  return message.replace(/\s*\(PostgreSQL[^)]*\)/gi, '').trim();
}

const API_BASE = ((import.meta as unknown as { env?: { VITE_API_URL?: string } }).env?.VITE_API_URL || '').replace(/\/+$/, '');

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const targetUrl = url.startsWith('http') ? url : `${API_BASE}${url}`;
  const res = await fetch(targetUrl, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = (await res.json()) as { error?: string };
      if (body?.error) msg = body.error;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export function validateMemberInput(input: MemberFormInput): string | null {
  const id = input.memberId.trim();
  if (id.length < FIELD_LIMITS.memberIdMin || id.length > FIELD_LIMITS.memberIdMax) {
    return `Member ID must be between ${FIELD_LIMITS.memberIdMin} and ${FIELD_LIMITS.memberIdMax} characters.`;
  }
  if (!REGEX_PATTERNS.memberId.test(id)) {
    return 'Member ID can only contain letters, numbers, hyphens (-), and underscores (_).';
  }
  const name = input.fullName.trim();
  if (name.length < FIELD_LIMITS.fullNameMin || name.length > FIELD_LIMITS.fullNameMax) {
    return 'Full name must be between 2 and 100 characters.';
  }
  const phone = input.phone.trim();
  if (phone.length < FIELD_LIMITS.phoneMin || phone.length > FIELD_LIMITS.phoneMax) {
    return 'Please enter a valid mobile or WhatsApp number (with country code if needed).';
  }
  if (!REGEX_PATTERNS.phone.test(phone)) {
    return 'Phone number must contain valid digits (e.g. 011-1235678 or +60111235678).';
  }
  const address = input.address.trim();
  if (address.length < FIELD_LIMITS.addressMin || address.length > FIELD_LIMITS.addressMax) {
    return 'Address must be between 2 and 250 characters.';
  }
  if (
    !Number.isFinite(input.monthlyFee) ||
    input.monthlyFee < FIELD_LIMITS.monthlyFeeMin ||
    input.monthlyFee > FIELD_LIMITS.monthlyFeeMax
  ) {
    return `Monthly fee must be between 0 and ${FIELD_LIMITS.monthlyFeeMax.toLocaleString()} RM.`;
  }
  if (!REGEX_PATTERNS.date.test(input.startDate)) {
    return 'Please select a valid Membership Start Date.';
  }
  if (!REGEX_PATTERNS.date.test(input.renewalDate)) {
    return 'Please select a valid Membership Renewal / Payment Date.';
  }
  return null;
}

export function suggestNextMemberId(existingMembers: Member[]): string {
  const used = new Set<number>();
  for (const m of existingMembers) {
    const match = m.memberId.match(/^MEM-(\d+)$/i);
    if (match) used.add(Number(match[1]));
  }
  // Start from MEM-001 (lowest unused ID) without disturbing existing MEM-101+ records
  let candidate = 1;
  while (used.has(candidate)) candidate++;
  return `MEM-${String(candidate).padStart(3, '0')}`;
}

export function subscribeMembers(
  onData: (members: Member[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<Member[]>('/api/members');
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  memberListeners.add(listener);

  return () => {
    active = false;
    memberListeners.delete(listener);
  };
}

export async function createMember(
  input: MemberFormInput,
  adminUid: string
): Promise<Member> {
  const err = validateMemberInput(input);
  if (err) throw new Error(err);

  const created = await apiJson<Member>('/api/members', {
    method: 'POST',
    body: JSON.stringify({
      ...input,
      createdBy: adminUid || 'admin',
    }),
  });
  emitMembersChanged();
  if (input.paymentMethod === 'Cash' || input.paymentMethod === 'Scan') {
    emitPaymentsChanged();
  }
  return created;
}

export async function updateMember(
  memberId: string,
  input: MemberFormInput,
  adminUid: string
): Promise<Member> {
  const err = validateMemberInput({ ...input, memberId });
  if (err) throw new Error(err);

  const updated = await apiJson<Member>(`/api/members/${encodeURIComponent(memberId)}`, {
    method: 'PUT',
    body: JSON.stringify({
      ...input,
      updatedBy: adminUid || 'admin',
    }),
  });
  emitMembersChanged();
  return updated;
}

export async function deleteMemberAndRecords(memberId: string): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/members/${encodeURIComponent(memberId)}`, {
    method: 'DELETE',
  });
  emitMembersChanged();
  emitAttendanceChanged();
}

export async function getMemberCard(memberId: string): Promise<MemberCard | null> {
  try {
    return await apiJson<MemberCard>(`/api/members/${encodeURIComponent(memberId)}/card`);
  } catch {
    return null;
  }
}

export async function uploadOrReplaceMemberCard(
  memberId: string,
  imageDataUrl: string,
  thumbDataUrl: string,
  mimeType: string,
  adminUid: string
): Promise<void> {
  await apiJson<{ ok: boolean }>(`/api/members/${encodeURIComponent(memberId)}/card`, {
    method: 'PUT',
    body: JSON.stringify({
      imageDataUrl,
      thumbDataUrl,
      mimeType,
      updatedBy: adminUid || 'admin',
    }),
  });
  emitMembersChanged();
}

export async function markMemberExpired(memberId: string): Promise<Member> {
  const updated = await apiJson<Member>(
    `/api/members/${encodeURIComponent(memberId)}/expire`,
    { method: 'PATCH' }
  );
  emitMembersChanged();
  return updated;
}

export async function markMemberInactive(memberId: string): Promise<Member> {
  const updated = await apiJson<Member>(
    `/api/members/${encodeURIComponent(memberId)}/inactive`,
    { method: 'PATCH' }
  );
  emitMembersChanged();
  return updated;
}

export async function renewMembership(
  memberId: string,
  renewalDate: string,
  monthlyFee: number,
  paymentMethod: WalkInPaymentMethod = 'Cash'
): Promise<Member> {
  const updated = await apiJson<Member>(
    `/api/members/${encodeURIComponent(memberId)}/renew`,
    {
      method: 'PATCH',
      body: JSON.stringify({ renewalDate, monthlyFee, paymentMethod }),
    }
  );
  emitMembersChanged();
  emitPaymentsChanged();
  return updated;
}

export function subscribeTodayAttendance(
  dateStr: string,
  onData: (records: AttendanceRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<AttendanceRecord[]>(
        `/api/attendance?date=${encodeURIComponent(dateStr)}`
      );
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  attendanceListeners.add(listener);

  return () => {
    active = false;
    attendanceListeners.delete(listener);
  };
}

export function subscribeMemberMonthAttendance(
  memberId: string,
  monthKey: string,
  onData: (records: AttendanceRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<AttendanceRecord[]>(
        `/api/attendance/member/${encodeURIComponent(memberId)}?monthKey=${encodeURIComponent(monthKey)}`
      );
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  attendanceListeners.add(listener);

  return () => {
    active = false;
    attendanceListeners.delete(listener);
  };
}

export async function markMemberAttendance(
  memberId: string,
  dateStr: string,
  status: AttendanceStatus,
  note: string,
  adminUid: string,
  _existed?: boolean
): Promise<void> {
  await apiJson<AttendanceRecord>('/api/attendance', {
    method: 'PUT',
    body: JSON.stringify({
      memberId,
      date: dateStr,
      status,
      note,
      markedBy: adminUid || 'admin',
    }),
  });
  emitAttendanceChanged();
}

export async function clearMemberAttendance(
  memberId: string,
  dateStr: string
): Promise<void> {
  await apiJson<{ deleted: boolean }>(
    `/api/attendance/${encodeURIComponent(memberId)}/${encodeURIComponent(dateStr)}`,
    {
      method: 'DELETE',
    }
  );
  emitAttendanceChanged();
}

export function subscribeWalkIns(
  dateStr: string,
  onData: (items: WalkInCustomer[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<WalkInCustomer[]>(
        `/api/walk-ins?date=${encodeURIComponent(dateStr)}`
      );
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  walkInListeners.add(listener);

  return () => {
    active = false;
    walkInListeners.delete(listener);
  };
}

export async function createWalkInCustomer(
  input: WalkInCustomerInput
): Promise<WalkInCustomer> {
  const created = await apiJson<WalkInCustomer>('/api/walk-ins', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  emitWalkInsChanged();
  return created;
}

export async function updateWalkInCustomer(
  id: number,
  input: WalkInCustomerInput
): Promise<WalkInCustomer> {
  const updated = await apiJson<WalkInCustomer>(`/api/walk-ins/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  emitWalkInsChanged();
  return updated;
}

export async function deleteWalkInCustomer(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/walk-ins/${id}`, {
    method: 'DELETE',
  });
  emitWalkInsChanged();
}

export function subscribeMemberPayments(
  dateStr: string,
  onData: (items: MemberPayment[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<MemberPayment[]>(
        `/api/member-payments?date=${encodeURIComponent(dateStr)}`
      );
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  paymentListeners.add(listener);

  return () => {
    active = false;
    paymentListeners.delete(listener);
  };
}

export function subscribeAllMemberPayments(
  onData: (items: MemberPayment[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<MemberPayment[]>('/api/member-payments?all=true');
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  paymentListeners.add(listener);

  return () => {
    active = false;
    paymentListeners.delete(listener);
  };
}

export async function createMemberPayment(
  input: MemberPaymentInput
): Promise<MemberPayment> {
  const created = await apiJson<MemberPayment>('/api/member-payments', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  emitPaymentsChanged();
  emitMembersChanged();
  emitPendingChanged();
  return created;
}

export async function updateMemberPayment(
  id: number,
  input: MemberPaymentInput
): Promise<MemberPayment> {
  const updated = await apiJson<MemberPayment>(`/api/member-payments/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  emitPaymentsChanged();
  return updated;
}

export async function deleteMemberPayment(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/member-payments/${id}`, {
    method: 'DELETE',
  });
  emitPaymentsChanged();
}

export function subscribeBeverageSales(
  dateStr: string,
  onData: (items: BeverageSale[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<BeverageSale[]>(
        `/api/beverage-sales?date=${encodeURIComponent(dateStr)}`
      );
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  beverageListeners.add(listener);

  return () => {
    active = false;
    beverageListeners.delete(listener);
  };
}

export async function createBeverageSale(
  input: BeverageSaleInput
): Promise<BeverageSale> {
  const created = await apiJson<BeverageSale>('/api/beverage-sales', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  emitBeverageChanged();
  if (input.note && input.memberId) {
    emitPendingChanged();
  }
  return created;
}

export async function updateBeverageSale(
  id: number,
  input: BeverageSaleInput
): Promise<BeverageSale> {
  const updated = await apiJson<BeverageSale>(`/api/beverage-sales/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  emitBeverageChanged();
  return updated;
}

export async function deleteBeverageSale(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/beverage-sales/${id}`, {
    method: 'DELETE',
  });
  emitBeverageChanged();
}

export interface GrandTotalPayload {
  fromDate: string;
  toDate: string;
  memberPayments: MemberPayment[];
  walkIns: WalkInCustomer[];
  beverageSales: BeverageSale[];
  staffPayments: StaffPayment[];
  expenses: ExpenseRecord[];
}

export async function fetchStaffPaymentsByDate(
  dateStr: string
): Promise<StaffPayment[]> {
  return apiJson<StaffPayment[]>(
    `/api/staff-payments?date=${encodeURIComponent(dateStr)}`
  );
}

export async function createExpense(input: ExpenseInput): Promise<ExpenseRecord> {
  return apiJson<ExpenseRecord>('/api/expenses', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateExpense(
  id: number,
  input: ExpenseInput
): Promise<ExpenseRecord> {
  return apiJson<ExpenseRecord>(`/api/expenses/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteExpense(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/expenses/${id}`, {
    method: 'DELETE',
  });
}

export function subscribePendingPayments(
  onData: (items: PendingPayment[]) => void,
  onError: (err: Error) => void
): () => void {
  let active = true;

  const load = async () => {
    try {
      const data = await apiJson<PendingPayment[]>('/api/pending-payments');
      if (active) onData(data);
    } catch (err) {
      if (active) onError(err instanceof Error ? err : new Error(String(err)));
    }
  };

  load();
  const listener = () => {
    load();
  };
  pendingListeners.add(listener);

  return () => {
    active = false;
    pendingListeners.delete(listener);
  };
}

export async function payPendingPayment(
  id: number,
  payload: {
    mode: 'full' | 'custom';
    customAmount?: number;
    paymentDate: string;
    paymentMethod?: 'Cash' | 'Scan';
  }
): Promise<{ cleared: boolean; paidAmount: number; remainingAmount: number }> {
  const res = await apiJson<{ cleared: boolean; paidAmount: number; remainingAmount: number }>(
    `/api/pending-payments/${id}/pay`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    }
  );
  emitPendingChanged();
  emitPaymentsChanged();
  return res;
}

export async function updatePendingPayment(
  id: number,
  input: { pendingAmount: number; note: string; paymentMethod: 'Cash' | 'Scan' }
): Promise<PendingPayment> {
  const res = await apiJson<PendingPayment>(`/api/pending-payments/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
  emitPendingChanged();
  return res;
}

export async function deletePendingPayment(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/pending-payments/${id}`, {
    method: 'DELETE',
  });
  emitPendingChanged();
}

export async function fetchWalkInHistory(): Promise<WalkInCustomer[]> {
  return apiJson<WalkInCustomer[]>('/api/walk-ins/history');
}

export async function fetchWalkInPromotions(dateStr: string): Promise<WalkInPromotion[]> {
  return apiJson<WalkInPromotion[]>(
    `/api/walk-in-promotions?date=${encodeURIComponent(dateStr)}`
  );
}

export async function createWalkInPromotion(
  input: WalkInPromotionInput
): Promise<WalkInPromotion> {
  return apiJson<WalkInPromotion>('/api/walk-in-promotions', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function deleteWalkInPromotion(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/walk-in-promotions/${id}`, {
    method: 'DELETE',
  });
}

export async function fetchStock(dateStr: string): Promise<{
  date: string;
  monthKey: string;
  items: StockItem[];
}> {
  return apiJson(`/api/stock?date=${encodeURIComponent(dateStr)}`);
}

export async function createStockItem(input: {
  itemName: string;
  category: string;
  unitPrice: number;
  currentStock: number;
  isCustom?: boolean;
}): Promise<StockItem> {
  return apiJson<StockItem>('/api/stock', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateStockItem(
  id: number,
  input: { unitPrice?: number; currentStock?: number; monthStartStock?: number }
): Promise<StockItem> {
  return apiJson<StockItem>(`/api/stock/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteStockItem(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/stock/${id}`, {
    method: 'DELETE',
  });
}

export async function createStaffPayment(
  input: StaffPaymentInput
): Promise<StaffPayment> {
  return apiJson<StaffPayment>('/api/staff-payments', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function updateStaffPayment(
  id: number,
  input: StaffPaymentInput
): Promise<StaffPayment> {
  return apiJson<StaffPayment>(`/api/staff-payments/${id}`, {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function deleteStaffPayment(id: number): Promise<void> {
  await apiJson<{ deleted: boolean }>(`/api/staff-payments/${id}`, {
    method: 'DELETE',
  });
}

export async function fetchGrandTotal(
  fromDate: string,
  toDate: string
): Promise<GrandTotalPayload> {
  return apiJson<GrandTotalPayload>(
    `/api/grand-total?from=${encodeURIComponent(fromDate)}&to=${encodeURIComponent(toDate)}`
  );
}

export async function fetchMonthlyBackup(month: string): Promise<Record<string, unknown>> {
  return apiJson(`/api/backup/export?month=${encodeURIComponent(month)}`);
}

export async function restoreMonthlyBackup(
  payload: Record<string, unknown[]>
): Promise<{ ok: boolean; restored: Record<string, number> }> {
  return apiJson('/api/backup/import', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface SharwanPayload {
  date: string;
  yesterdayDate?: string;
  autoYesterdayAmount?: number;
  yesterdayAmount: number;
  receivedBySharwanYesterday: number;
  receivedBySharwanToday: number;
  yesterdayAmountWithStaff: number;
  amountWithStaff: number;
  todayAmount: number;
  drinksWaterCash: number;
  drinksWaterScan: number;
  sharwanExpense: number;
  expenseNote: string;
  grandTotal: number;
  amountWithSharwan: number;
  cashGrandTotal: number;
  handoverRequest: {
    id: number;
    requestDate: string;
    amount: number;
    status: 'pending' | 'approved' | 'expired';
    requestedBy: string;
    createdAt: string;
  } | null;
  saved: boolean;
}

export async function fetchSharwanData(dateStr: string): Promise<SharwanPayload> {
  return apiJson<SharwanPayload>(`/api/sharwan?date=${encodeURIComponent(dateStr)}`);
}

export async function saveSharwanData(input: {
  date: string;
  yesterdayAmount?: number;
  receivedBySharwanYesterday?: number;
  receivedBySharwanToday?: number;
  yesterdayAmountWithStaff?: number;
  amountWithStaff: number;
  sharwanExpense: number;
  expenseNote: string;
  actorRole?: 'sharwan' | 'admin';
}): Promise<SharwanPayload> {
  return apiJson<SharwanPayload>('/api/sharwan', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export async function submitSharwanRequest(input: {
  date: string;
  amount: number;
  requestedBy?: string;
}): Promise<{ id: number; requestDate: string; amount: number; status: string }> {
  return apiJson('/api/sharwan/request', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function approveSharwanRequest(
  id: number
): Promise<{ ok: boolean; approvedAmount: number; receivedToday: number }> {
  return apiJson(`/api/sharwan/request/${id}/approve`, { method: 'POST' });
}

export async function fetchStaffEditLimit(): Promise<{
  count: number;
  limit: number;
  remaining: number;
}> {
  return apiJson('/api/staff/edit-limit');
}

export async function fetchAuditLogs(
  dateStr: string,
  actor?: 'staff' | 'sharwan'
): Promise<
  {
    id: number;
    actorRole: 'staff' | 'sharwan';
    action: 'create' | 'update' | 'delete';
    entityType: string;
    entityId: string;
    summary: string;
    previousData: unknown;
    newData: unknown;
    logDate: string;
    undone: boolean;
    createdAt: string;
  }[]
> {
  const qs = new URLSearchParams({ date: dateStr });
  if (actor) qs.set('actor', actor);
  return apiJson(`/api/audit-logs?${qs.toString()}`);
}

export async function undoAuditLog(id: number): Promise<{ ok: boolean; undone: boolean }> {
  return apiJson(`/api/audit-logs/${id}/undo`, { method: 'POST' });
}
