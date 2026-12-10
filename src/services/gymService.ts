import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  db,
  handleFirestoreError,
  OperationType,
  PASSWORD_ADMIN_EMAIL,
  PRIMARY_ADMIN_EMAIL,
} from '../lib/firebase';
import {
  addDaysToDateStr,
  addMonthsToDateStr,
  calculateStatusFromRenewal,
  getMonthKey,
  getTodayStr,
} from '../lib/dateUtils';
import { createDemoIdCardImages } from '../lib/imageUtils';
import {
  AdminUser,
  AttendanceRecord,
  AttendanceStatus,
  FIELD_LIMITS,
  GymSettings,
  Member,
  MemberCard,
  MemberFormInput,
  REGEX_PATTERNS,
} from '../types/gym';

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
    return 'Please enter a valid mobile or WhatsApp number.';
  }
  if (!REGEX_PATTERNS.phone.test(phone)) {
    return 'Phone number must contain valid digits (e.g. 0300-1234567 or +923001234567).';
  }
  const email = input.email.trim();
  if (email.length > FIELD_LIMITS.emailMax) {
    return 'Email address is too long.';
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return 'Please enter a valid email address or leave it blank.';
  }
  if (!Number.isFinite(input.age) || input.age < FIELD_LIMITS.ageMin || input.age > FIELD_LIMITS.ageMax) {
    return `Age must be between ${FIELD_LIMITS.ageMin} and ${FIELD_LIMITS.ageMax}.`;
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
    return `Monthly fee must be between 0 and ${FIELD_LIMITS.monthlyFeeMax.toLocaleString()} PKR.`;
  }
  if (!REGEX_PATTERNS.date.test(input.startDate)) {
    return 'Please select a valid Membership Start Date.';
  }
  if (!REGEX_PATTERNS.date.test(input.renewalDate)) {
    return 'Please select a valid Membership Renewal Date.';
  }
  return null;
}

export async function verifyAdminAccess(
  uid: string,
  email: string | null,
  emailVerified: boolean,
  hasPasswordProvider: boolean = false
): Promise<boolean> {
  if (email === PASSWORD_ADMIN_EMAIL && hasPasswordProvider) return true;
  if (!emailVerified) return false;
  if (email === PRIMARY_ADMIN_EMAIL) return true;
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeMembers(
  onData: (members: Member[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'members';
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(250));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => d.data() as Member);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeTodayAttendance(
  dateStr: string,
  onData: (records: AttendanceRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'attendance';
  const q = query(collection(db, path), where('date', '==', dateStr), limit(300));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<AttendanceRecord, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export function subscribeMemberMonthAttendance(
  memberId: string,
  monthKey: string,
  onData: (records: AttendanceRecord[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = 'attendance';
  const memberMonthKey = `${memberId}__${monthKey}`;
  const q = query(
    collection(db, path),
    where('memberMonthKey', '==', memberMonthKey),
    limit(40)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({
        ...(d.data() as Omit<AttendanceRecord, 'id'>),
        id: d.id,
      }));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function getMemberCard(memberId: string): Promise<MemberCard | null> {
  const path = `memberCards/${memberId}`;
  try {
    const snap = await getDoc(doc(db, 'memberCards', memberId));
    return snap.exists() ? (snap.data() as MemberCard) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createMember(input: MemberFormInput, adminUid: string): Promise<void> {
  const validationError = validateMemberInput(input);
  if (validationError) throw new Error(validationError);

  const memberId = input.memberId.trim();
  const memberPath = `members/${memberId}`;

  try {
    const existingSnap = await getDoc(doc(db, 'members', memberId));
    if (existingSnap.exists()) {
      throw new Error(`Member ID "${memberId}" already exists. Please choose a unique Member ID.`);
    }

    const hasImage = Boolean(input.imageDataUrl && input.imageDataUrl.startsWith('data:image/'));
    const safeThumb = (input.thumbDataUrl || '').slice(0, FIELD_LIMITS.thumbMaxChars);

    await setDoc(doc(db, 'members', memberId), {
      memberId,
      fullName: input.fullName.trim().slice(0, FIELD_LIMITS.fullNameMax),
      phone: input.phone.trim().slice(0, FIELD_LIMITS.phoneMax),
      email: input.email.trim().slice(0, FIELD_LIMITS.emailMax),
      gender: input.gender,
      age: Math.round(input.age),
      address: input.address.trim().slice(0, FIELD_LIMITS.addressMax),
      monthlyFee: Math.round(input.monthlyFee),
      startDate: input.startDate,
      renewalDate: input.renewalDate,
      status: input.status,
      hasIdCard: hasImage,
      idCardThumb: hasImage ? safeThumb : '',
      isDemo: false,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (hasImage && input.imageDataUrl) {
      await setDoc(doc(db, 'memberCards', memberId), {
        memberId,
        imageDataUrl: input.imageDataUrl.slice(0, FIELD_LIMITS.cardImageMaxChars),
        mimeType: (input.mimeType || 'image/jpeg').slice(0, 50),
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already exists')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }
}

export async function updateMember(
  memberId: string,
  input: MemberFormInput,
  adminUid: string,
  currentlyHasCard: boolean,
  currentThumb: string
): Promise<void> {
  const validationError = validateMemberInput({ ...input, memberId });
  if (validationError) throw new Error(validationError);

  const memberPath = `members/${memberId}`;
  const hasNewImage = Boolean(input.imageDataUrl && input.imageDataUrl.startsWith('data:image/'));
  const removeCard = Boolean(input.removeIdCard) && !hasNewImage;

  const nextHasCard = hasNewImage ? true : removeCard ? false : currentlyHasCard;
  const nextThumb = hasNewImage
    ? (input.thumbDataUrl || '').slice(0, FIELD_LIMITS.thumbMaxChars)
    : removeCard
      ? ''
      : currentThumb;

  try {
    const ops: Promise<unknown>[] = [
      updateDoc(doc(db, 'members', memberId), {
        fullName: input.fullName.trim().slice(0, FIELD_LIMITS.fullNameMax),
        phone: input.phone.trim().slice(0, FIELD_LIMITS.phoneMax),
        email: input.email.trim().slice(0, FIELD_LIMITS.emailMax),
        gender: input.gender,
        age: Math.round(input.age),
        address: input.address.trim().slice(0, FIELD_LIMITS.addressMax),
        monthlyFee: Math.round(input.monthlyFee),
        startDate: input.startDate,
        renewalDate: input.renewalDate,
        status: input.status,
        hasIdCard: nextHasCard,
        idCardThumb: nextThumb,
        updatedAt: serverTimestamp(),
      }),
    ];

    if (hasNewImage && input.imageDataUrl) {
      ops.push(
        setDoc(doc(db, 'memberCards', memberId), {
          memberId,
          imageDataUrl: input.imageDataUrl.slice(0, FIELD_LIMITS.cardImageMaxChars),
          mimeType: (input.mimeType || 'image/jpeg').slice(0, 50),
          updatedBy: adminUid,
          updatedAt: serverTimestamp(),
        })
      );
    } else if (removeCard) {
      ops.push(
        deleteDoc(doc(db, 'memberCards', memberId)).catch(() => {
          // Ignore if card did not exist
        })
      );
    }

    await Promise.all(ops);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, memberPath);
  }
}

export async function uploadOrReplaceMemberCard(
  memberId: string,
  imageDataUrl: string,
  thumbDataUrl: string,
  mimeType: string,
  adminUid: string
): Promise<void> {
  const cardPath = `memberCards/${memberId}`;
  try {
    await Promise.all([
      setDoc(doc(db, 'memberCards', memberId), {
        memberId,
        imageDataUrl: imageDataUrl.slice(0, FIELD_LIMITS.cardImageMaxChars),
        mimeType: (mimeType || 'image/jpeg').slice(0, 50),
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      }),
      updateDoc(doc(db, 'members', memberId), {
        hasIdCard: true,
        idCardThumb: thumbDataUrl.slice(0, FIELD_LIMITS.thumbMaxChars),
        updatedAt: serverTimestamp(),
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, cardPath);
  }
}

export async function renewMembership(
  memberId: string,
  newRenewalDate: string,
  newMonthlyFee: number
): Promise<void> {
  if (!REGEX_PATTERNS.date.test(newRenewalDate)) {
    throw new Error('Please choose a valid renewal date.');
  }
  if (!Number.isFinite(newMonthlyFee) || newMonthlyFee < 0 || newMonthlyFee > FIELD_LIMITS.monthlyFeeMax) {
    throw new Error('Please enter a valid monthly fee in PKR.');
  }
  const memberPath = `members/${memberId}`;
  const computedStatus = calculateStatusFromRenewal(newRenewalDate);

  try {
    await updateDoc(doc(db, 'members', memberId), {
      renewalDate: newRenewalDate,
      monthlyFee: Math.round(newMonthlyFee),
      status: computedStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, memberPath);
  }
}

export async function deleteMemberAndRecords(memberId: string): Promise<void> {
  const memberPath = `members/${memberId}`;
  try {
    const attQuery = query(
      collection(db, 'attendance'),
      where('memberId', '==', memberId),
      limit(400)
    );
    const [attSnap] = await Promise.all([
      getDocs(attQuery),
      deleteDoc(doc(db, 'memberCards', memberId)).catch(() => undefined),
    ]);

    const batch = writeBatch(db);
    attSnap.docs.forEach((d) => batch.delete(d.ref));
    batch.delete(doc(db, 'members', memberId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, memberPath);
  }
}

export async function markMemberAttendance(
  memberId: string,
  dateStr: string,
  status: AttendanceStatus,
  note: string,
  adminUid: string,
  knownExists?: boolean
): Promise<void> {
  if (!REGEX_PATTERNS.date.test(dateStr)) {
    throw new Error('Invalid attendance date.');
  }
  const monthKey = dateStr.slice(0, 7);
  const memberMonthKey = `${memberId}__${monthKey}`;
  const recordId = `${memberId}__${dateStr}`;
  const attPath = `attendance/${recordId}`;
  const safeNote = note.trim().slice(0, FIELD_LIMITS.noteMax);

  try {
    if (knownExists === true) {
      await updateDoc(doc(db, 'attendance', recordId), {
        status,
        note: safeNote,
        markedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (knownExists === false) {
      await setDoc(doc(db, 'attendance', recordId), {
        memberId,
        date: dateStr,
        monthKey,
        memberMonthKey,
        status,
        note: safeNote,
        markedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existingSnap = await getDoc(doc(db, 'attendance', recordId));
    if (existingSnap.exists()) {
      await updateDoc(doc(db, 'attendance', recordId), {
        status,
        note: safeNote,
        markedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'attendance', recordId), {
        memberId,
        date: dateStr,
        monthKey,
        memberMonthKey,
        status,
        note: safeNote,
        markedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, attPath);
  }
}

export async function clearMemberAttendance(memberId: string, dateStr: string): Promise<void> {
  const recordId = `${memberId}__${dateStr}`;
  const attPath = `attendance/${recordId}`;
  try {
    await deleteDoc(doc(db, 'attendance', recordId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, attPath);
  }
}

export function buildDefaultGymSettings(adminUid: string): GymSettings {
  return {
    gymName: 'IronPulse Fitness Club',
    ownerName: 'Gym Administrator',
    contactPhone: '0300-5550199',
    address: 'Main Boulevard, Gulberg III, Lahore',
    currency: 'PKR',
    defaultMonthlyFee: 4500,
    expiringSoonDays: 7,
    demoSeeded: false,
    updatedBy: adminUid,
    updatedAt: Timestamp.now(),
  };
}

export async function getOrCreateGymSettings(adminUid: string): Promise<GymSettings> {
  const path = 'gymSettings/config';
  try {
    const snap = await getDoc(doc(db, 'gymSettings', 'config'));
    if (snap.exists()) {
      return snap.data() as GymSettings;
    }
    const defaults = buildDefaultGymSettings(adminUid);
    await setDoc(doc(db, 'gymSettings', 'config'), {
      ...defaults,
      updatedAt: serverTimestamp(),
    });
    return defaults;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateGymSettings(
  updates: Pick<
    GymSettings,
    'gymName' | 'ownerName' | 'contactPhone' | 'address' | 'defaultMonthlyFee' | 'expiringSoonDays'
  > & { demoSeeded: boolean },
  adminUid: string
): Promise<void> {
  const path = 'gymSettings/config';
  try {
    await updateDoc(doc(db, 'gymSettings', 'config'), {
      gymName: updates.gymName.trim().slice(0, FIELD_LIMITS.gymNameMax),
      ownerName: updates.ownerName.trim().slice(0, 100),
      contactPhone: updates.contactPhone.trim().slice(0, 30),
      address: updates.address.trim().slice(0, 200),
      defaultMonthlyFee: Math.max(0, Math.min(FIELD_LIMITS.monthlyFeeMax, Math.round(updates.defaultMonthlyFee))),
      expiringSoonDays: Math.max(1, Math.min(60, Math.round(updates.expiringSoonDays))),
      demoSeeded: updates.demoSeeded,
      updatedBy: adminUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listAuthorizedAdmins(): Promise<AdminUser[]> {
  const path = 'admins';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as AdminUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addAuthorizedAdmin(
  uid: string,
  email: string,
  name: string,
  addedByUid: string
): Promise<void> {
  const cleanUid = uid.trim();
  if (!REGEX_PATTERNS.memberId.test(cleanUid)) {
    throw new Error('Admin ID can only contain letters, numbers, hyphens, and underscores.');
  }
  const path = `admins/${cleanUid}`;
  try {
    await setDoc(doc(db, 'admins', cleanUid), {
      uid: cleanUid,
      email: email.trim().slice(0, 120),
      name: name.trim().slice(0, 100),
      role: 'admin',
      addedBy: addedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeAuthorizedAdmin(uid: string): Promise<void> {
  const path = `admins/${uid}`;
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Fast, idempotent one-time demo seeding (2 parallel-optimized batches, zero sequential getDoc loops).
 */
export async function seedDemoDataIfNeeded(
  adminUid: string,
  forceSeed: boolean = false
): Promise<{ seeded: boolean; settings: GymSettings }> {
  const [settingsSnap, existingDemoSnap] = await Promise.all([
    getDoc(doc(db, 'gymSettings', 'config')),
    forceSeed
      ? Promise.resolve(null)
      : getDocs(query(collection(db, 'members'), where('isDemo', '==', true), limit(1))),
  ]);

  let settings: GymSettings;
  if (settingsSnap.exists()) {
    settings = settingsSnap.data() as GymSettings;
  } else {
    settings = buildDefaultGymSettings(adminUid);
    await setDoc(doc(db, 'gymSettings', 'config'), {
      ...settings,
      updatedAt: serverTimestamp(),
    });
  }

  if (!forceSeed && (settings.demoSeeded || (existingDemoSnap && !existingDemoSnap.empty))) {
    if (!settings.demoSeeded) {
      updateDoc(doc(db, 'gymSettings', 'config'), {
        demoSeeded: true,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }
    return { seeded: false, settings: { ...settings, demoSeeded: true } };
  }

  const today = getTodayStr();
  const demoSpecs = [
    {
      memberId: 'GYM-1001',
      fullName: 'Hamza Tariq',
      phone: '0300-4829104',
      email: 'hamza.tariq@example.pk',
      gender: 'Male' as const,
      age: 26,
      address: 'House 14, Block H, Johar Town, Lahore',
      monthlyFee: 5000,
      startDate: addMonthsToDateStr(today, -3),
      renewalDate: addDaysToDateStr(today, 18),
      status: 'Active' as const,
      accentHex: '#F97316',
    },
    {
      memberId: 'GYM-1002',
      fullName: 'Ayesha Siddiqui',
      phone: '0321-8841209',
      email: 'ayesha.siddiqui@example.pk',
      gender: 'Female' as const,
      age: 24,
      address: 'Street 7, F-10/3, Islamabad',
      monthlyFee: 6000,
      startDate: addMonthsToDateStr(today, -2),
      renewalDate: addDaysToDateStr(today, 3),
      status: 'Active' as const,
      accentHex: '#22C55E',
    },
    {
      memberId: 'GYM-1003',
      fullName: 'Bilal Mahmood',
      phone: '0333-9120455',
      email: 'bilal.mahmood@example.pk',
      gender: 'Male' as const,
      age: 31,
      address: 'Phase 5, DHA, Karachi',
      monthlyFee: 4500,
      startDate: addMonthsToDateStr(today, -1),
      renewalDate: addDaysToDateStr(today, 5),
      status: 'Active' as const,
      accentHex: '#F59E0B',
    },
    {
      memberId: 'GYM-1004',
      fullName: 'Usman Farooq',
      phone: '0345-7712380',
      email: 'usman.farooq@example.pk',
      gender: 'Male' as const,
      age: 29,
      address: 'Model Town Link Road, Lahore',
      monthlyFee: 4000,
      startDate: addMonthsToDateStr(today, -4),
      renewalDate: addDaysToDateStr(today, -4),
      status: 'Expired' as const,
      accentHex: '#EF4444',
    },
    {
      memberId: 'GYM-1005',
      fullName: 'Zainab Raza',
      phone: '0312-6059912',
      email: 'zainab.raza@example.pk',
      gender: 'Female' as const,
      age: 22,
      address: 'Bahria Town Phase 4, Rawalpindi',
      monthlyFee: 8000,
      startDate: addMonthsToDateStr(today, -2),
      renewalDate: addDaysToDateStr(today, 24),
      status: 'Active' as const,
      accentHex: '#F97316',
    },
    {
      memberId: 'GYM-1006',
      fullName: 'Kamran Qureshi',
      phone: '0301-3349821',
      email: 'kamran.qureshi@example.pk',
      gender: 'Male' as const,
      age: 35,
      address: 'Clifton Block 2, Karachi',
      monthlyFee: 3500,
      startDate: addMonthsToDateStr(today, -5),
      renewalDate: addDaysToDateStr(today, -22),
      status: 'Inactive' as const,
      accentHex: '#64748B',
    },
  ];

  // Batch 1: Write all 6 demo members in one commit
  const membersBatch = writeBatch(db);
  const generatedCards: Record<string, { imageDataUrl: string; thumbDataUrl: string; mimeType: string }> = {};

  for (const m of demoSpecs) {
    const cardAssets = createDemoIdCardImages({
      memberId: m.memberId,
      fullName: m.fullName,
      phone: m.phone,
      renewalDate: m.renewalDate,
      accentHex: m.accentHex,
    });
    generatedCards[m.memberId] = cardAssets;

    membersBatch.set(doc(db, 'members', m.memberId), {
      memberId: m.memberId,
      fullName: m.fullName,
      phone: m.phone,
      email: m.email,
      gender: m.gender,
      age: m.age,
      address: m.address,
      monthlyFee: m.monthlyFee,
      startDate: m.startDate,
      renewalDate: m.renewalDate,
      status: m.status,
      hasIdCard: Boolean(cardAssets.imageDataUrl),
      idCardThumb: cardAssets.thumbDataUrl,
      isDemo: true,
      createdBy: adminUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  await membersBatch.commit();

  // Batch 2: Write ID cards, sample attendance, and mark demoSeeded = true
  const detailsBatch = writeBatch(db);
  for (const m of demoSpecs) {
    const card = generatedCards[m.memberId];
    if (card.imageDataUrl) {
      detailsBatch.set(doc(db, 'memberCards', m.memberId), {
        memberId: m.memberId,
        imageDataUrl: card.imageDataUrl,
        mimeType: card.mimeType,
        updatedBy: adminUid,
        updatedAt: serverTimestamp(),
      });
    }

    const offsets = m.status === 'Inactive' ? [-16, -12, -8, -4] : [0, -1, -2, -4, -6, -9, -12];
    offsets.forEach((offset, idx) => {
      const dateStr = addDaysToDateStr(today, offset);
      const monthKey = dateStr.slice(0, 7);
      const recordId = `${m.memberId}__${dateStr}`;
      const isAbsent =
        (m.memberId === 'GYM-1004' && offset === 0) ||
        (m.memberId === 'GYM-1003' && offset === -2) ||
        (m.memberId === 'GYM-1002' && offset === -4) ||
        (m.memberId === 'GYM-1006' && idx % 2 === 0);

      detailsBatch.set(doc(db, 'attendance', recordId), {
        memberId: m.memberId,
        date: dateStr,
        monthKey,
        memberMonthKey: `${m.memberId}__${monthKey}`,
        status: isAbsent ? 'Absent' : 'Present',
        note: '',
        markedBy: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
  }

  detailsBatch.update(doc(db, 'gymSettings', 'config'), {
    demoSeeded: true,
    updatedBy: adminUid,
    updatedAt: serverTimestamp(),
  });

  await detailsBatch.commit();
  return { seeded: true, settings: { ...settings, demoSeeded: true } };
}

export async function removeAllDemoData(): Promise<number> {
  const path = 'members';
  try {
    const demoQuery = query(collection(db, path), where('isDemo', '==', true), limit(50));
    const snap = await getDocs(demoQuery);
    await Promise.all(snap.docs.map((d) => deleteMemberAndRecords(d.id)));
    return snap.docs.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function suggestNextMemberId(members: Member[]): string {
  let maxNum = 1000;
  for (const m of members) {
    const match = m.memberId.match(/(\d+)$/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > maxNum) maxNum = n;
    }
  }
  return `GYM-${maxNum + 1}`;
}

export function getDefaultMonthTuple(): { year: number; monthIndex0: number; monthKey: string } {
  const now = new Date();
  return {
    year: now.getFullYear(),
    monthIndex0: now.getMonth(),
    monthKey: getMonthKey(now.getFullYear(), now.getMonth()),
  };
}
