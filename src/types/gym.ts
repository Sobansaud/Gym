import { Timestamp } from 'firebase/firestore';

export type Gender = 'Male' | 'Female' | 'Other';
export type MembershipStatus = 'Active' | 'Expired' | 'Inactive';
export type AttendanceStatus = 'Present' | 'Absent';

export type NavSection =
  | 'dashboard'
  | 'add-member'
  | 'members'
  | 'member-profile'
  | 'attendance'
  | 'renewals'
  | 'settings';

// Synchronized verbatim with firebase-blueprint.json
export const FIELD_LIMITS = {
  memberIdMin: 3,
  memberIdMax: 32,
  fullNameMin: 2,
  fullNameMax: 100,
  phoneMin: 7,
  phoneMax: 24,
  emailMax: 120,
  addressMin: 2,
  addressMax: 250,
  ageMin: 10,
  ageMax: 110,
  monthlyFeeMin: 0,
  monthlyFeeMax: 500000,
  thumbMaxChars: 60000,
  cardImageMaxChars: 750000,
  noteMax: 200,
  gymNameMin: 2,
  gymNameMax: 100,
} as const;

export const REGEX_PATTERNS = {
  memberId: /^[a-zA-Z0-9_-]+$/,
  date: /^\d{4}-\d{2}-\d{2}$/,
  monthKey: /^\d{4}-\d{2}$/,
  phone: /^[+\d][\d\s-]{5,22}\d$/,
} as const;

export interface Member {
  memberId: string;
  fullName: string;
  phone: string;
  email: string;
  gender: Gender;
  age: number;
  address: string;
  monthlyFee: number;
  startDate: string; // YYYY-MM-DD
  renewalDate: string; // YYYY-MM-DD
  status: MembershipStatus;
  hasIdCard: boolean;
  idCardThumb: string;
  isDemo: boolean;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface MemberFormInput {
  memberId: string;
  fullName: string;
  phone: string;
  email: string;
  gender: Gender;
  age: number;
  address: string;
  monthlyFee: number;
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
  updatedAt: Timestamp;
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
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface GymSettings {
  gymName: string;
  ownerName: string;
  contactPhone: string;
  address: string;
  currency: 'PKR';
  defaultMonthlyFee: number;
  expiringSoonDays: number;
  demoSeeded: boolean;
  updatedBy: string;
  updatedAt: Timestamp;
}

export interface AdminUser {
  uid: string;
  email: string;
  name: string;
  role: 'admin';
  addedBy: string;
  createdAt: Timestamp;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}
