export type MembershipStatus = 'Active' | 'Expired' | 'Inactive';
export type AttendanceStatus = 'Present' | 'Absent';
export type WalkInPaymentMethod = 'Cash' | 'Scan';

export type NavSection =
  | 'members-hub'
  | 'members-directory'
  | 'attendance-section'
  | 'payments-section'
  | 'payment-date-section'
  | 'grand-total-section'
  | 'stock-section'
  | 'changes-today-section'
  | 'member-profile';

export type StockTab =
  | 'current-stock'
  | 'today-sold'
  | 'day-wise-sold'
  | 'month-start'
  | 'month-end';

export type PaymentDateTab =
  | 'tomorrow'
  | 'today'
  | 'past-due'
  | 'already-paid'
  | 'unpaid';

export type PaymentsTab =
  | 'members-cash'
  | 'members-scan'
  | 'walkin-cash'
  | 'walkin-scan'
  | 'walkin-promotion'
  | 'beverage-cash'
  | 'beverage-scan'
  | 'pending-payments'
  | 'paid-to-staff'
  | 'expenses';

export type BeverageCategory = 'Water' | 'Drinks' | 'Proteins' | 'Other';
export type PromotionType = 'Review' | 'TikTok' | 'Instagram' | 'Free';

export type MembersHubTab =
  | 'add-member'
  | 'edit-member'
  | 'expired-members';

export type UserRole = 'admin' | 'staff';

export type GrandTotalTab =
  | 'cash-membership-walkin'
  | 'scan-membership-walkin'
  | 'cash-drinks-proteins'
  | 'scan-drinks-proteins'
  | 'cash-all-except-protein'
  | 'scan-all-except-protein'
  | 'paid-to-staff'
  | 'yesterday-staff-pay'
  | 'expenses'
  | 'grand-total-summary';

export type MembersDirectoryTab = 'active-members' | 'total-all-members' | 'inactive-members' | 'expired-members' | 'new-members';
export type AttendanceSectionTab = 'members-attendance' | 'walk-in-customers';

export const FIELD_LIMITS = {
  memberIdMin: 3,
  memberIdMax: 32,
  fullNameMin: 2,
  fullNameMax: 100,
  phoneMin: 7,
  phoneMax: 24,
  addressMin: 0,
  addressMax: 250,
  monthlyFeeMin: 0,
  monthlyFeeMax: 500000,
  thumbMaxChars: 60000,
  cardImageMaxChars: 750000,
  noteMax: 200,
} as const;

export const REGEX_PATTERNS = {
  memberId: /^[a-zA-Z0-9_-]+$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  monthKey: /^\d{4}-\d{2}$/,
  phone: /^[+\d][\d\s-]{5,22}\d$/,
} as const;

export type MemberLanguage = 'English' | 'Chinese' | 'Burmese' | 'Malay';
export type DoorAccessMethod = 'Face ID' | 'Fingerprint' | 'Password' | 'Not Yet';

export interface Member {
  memberId: string;
  fullName: string;
  phone: string;
  address: string;
  monthlyFee: number;
  registrationFee: number;
  discountPercent: number;
  profilePicture?: string;
  receiptDataUrl?: string;
  note?: string;
  language?: MemberLanguage;
  doorAccess?: DoorAccessMethod;
  paymentMethod?: WalkInPaymentMethod | 'None';
  firstPaymentAmount?: number;
  startDate: string; // YYYY-MM-DD
  renewalDate: string; // YYYY-MM-DD
  status: MembershipStatus;
  hasIdCard: boolean;
  idCardThumb: string;
  isDemo: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemberFormInput {
  memberId: string;
  fullName: string;
  phone: string;
  address: string;
  monthlyFee: number;
  registrationFee?: number;
  discountPercent?: number;
  profilePicture?: string;
  receiptDataUrl?: string;
  note?: string;
  language?: MemberLanguage;
  doorAccess?: DoorAccessMethod;
  paymentMethod?: WalkInPaymentMethod | 'None';
  firstPaymentAmount?: number;
  startDate: string;
  renewalDate: string;
  status: MembershipStatus;
  imageDataUrl?: string | null;
  thumbDataUrl?: string | null;
  mimeType?: string | null;
  removeIdCard?: boolean;
}

export interface MemberCard {
  memberId: string;
  imageDataUrl: string;
  mimeType: string;
  updatedBy: string;
  updatedAt: string;
}

export interface AttendanceRecord {
  id: string; // {memberId}__{YYYY-MM-DD}
  memberId: string;
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  memberMonthKey: string; // {memberId}__{YYYY-MM}
  status: AttendanceStatus;
  note: string;
  markedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface WalkInCustomer {
  id: number;
  customerName: string;
  phone: string;
  paymentMethod: WalkInPaymentMethod;
  amount: number;
  receiptDataUrl?: string;
  visitDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface WalkInCustomerInput {
  customerName: string;
  phone: string;
  paymentMethod: WalkInPaymentMethod;
  amount: number;
  receiptDataUrl?: string;
  visitDate: string;
}

export interface WalkInPromotion {
  id: number;
  customerName: string;
  phone: string;
  promotionType: PromotionType;
  receiptDataUrl?: string;
  visitDate: string;
  createdAt: string;
}

export interface WalkInPromotionInput {
  customerName: string;
  phone: string;
  promotionType: PromotionType;
  receiptDataUrl?: string;
  visitDate: string;
}

export interface StockItem {
  id: number;
  itemName: string;
  category: string;
  unitPrice: number;
  currentStock: number;
  monthStartStock: number;
  monthKey: string;
  isCustom: boolean;
  soldOnDate?: number;
  soldInMonth?: number;
  remainingOnDate?: number;
  monthEndStock?: number;
  createdAt: string;
}

export interface MemberPayment {
  id: number;
  memberId: string;
  fullName: string;
  phone: string;
  amount: number;
  paymentMethod: WalkInPaymentMethod;
  paymentDate: string;
  note: string;
  receiptDataUrl?: string;
  createdAt: string;
}

export interface MemberPaymentInput {
  memberId: string;
  amount: number;
  paymentMethod: WalkInPaymentMethod;
  paymentDate: string;
  note?: string;
  months?: number;
  pendingAmount?: number;
  receiptDataUrl?: string;
}

export interface BeverageSale {
  id: number;
  category: BeverageCategory;
  itemName: string;
  quantity: number;
  amount: number;
  paymentMethod: WalkInPaymentMethod;
  note?: string;
  receiptDataUrl?: string;
  saleDate: string;
  createdAt: string;
}

export interface BeverageSaleInput {
  category: BeverageCategory;
  itemName: string;
  quantity: number;
  amount: number;
  paymentMethod: WalkInPaymentMethod;
  receiptDataUrl?: string;
  saleDate: string;
  note?: string;
  memberId?: string;
}

export interface StaffPayment {
  id: number;
  staffName: string;
  phone: string;
  amount: number;
  paymentDate: string;
  createdAt: string;
}

export interface StaffPaymentInput {
  staffName: string;
  phone: string;
  amount: number;
  paymentDate: string;
}

export interface PendingPayment {
  id: number;
  memberId: string;
  fullName: string;
  phone: string;
  pendingAmount: number;
  note: string;
  paymentMethod: WalkInPaymentMethod;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseRecord {
  id: number;
  description: string;
  amount: number;
  expenseDate: string;
  receiptDataUrl?: string;
  createdAt: string;
}

export interface ExpenseInput {
  description: string;
  amount: number;
  expenseDate: string;
  receiptDataUrl?: string;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}

export interface AuditLogRecord {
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
}

export interface CashHandoverRequest {
  id: number;
  requestDate: string;
  amount: number;
  status: 'pending' | 'approved' | 'expired';
  requestedBy: string;
  createdAt: string;
}
