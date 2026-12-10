# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Admin-Only PII & Operations**: Member records contain PII (`phone`, `email`, `address`, `idCardThumb`) and ID cards (`memberCards`). Only verified, authorized gym admins (`isAdmin()`) can read, list, create, update, or delete any gym collection.
2. **Unique Member IDs & No Duplicates**: `members/{memberId}` uses `memberId` as the document ID, enforced with `data.memberId == memberId` and `isValidId(memberId)`.
3. **Attendance Integrity (Master Gate)**: `attendance/{recordId}` cannot exist without a valid parent member in `/members/{memberId}` (`exists(/databases/$(database)/documents/members/$(incoming().memberId))`) and must use deterministic composite ID `{memberId}__{date}` (`recordId == incoming().memberId + '__' + incoming().date`) to prevent duplicate attendance records for the same member and date.
4. **ID Card Integrity (Master Gate)**: `memberCards/{memberId}` cannot be created unless `/members/{memberId}` exists, and `incoming().memberId == memberId`.
5. **Immutable Audit Fields & Server Time**: `createdAt` and `createdBy` cannot be altered after creation. All `createdAt` and `updatedAt` fields must equal `request.time`.
6. **Admin Privilege Escalation Prevention**: Only the bootstrapped primary admin (`codeverse627@gmail.com` with `email_verified == true`) can create or delete documents in `/admins/{uid}`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield PERMISSION_DENIED)
1. **Unauthenticated Member Read**: `GET /members/GYM-1001` with `auth == null`.
2. **Non-Admin Member List (PII Scraping)**: `LIST /members` as `auth = { uid: "random1", token: { email: "stranger@gmail.com", email_verified: true } }`.
3. **Email Spoofing (Unverified Admin Email)**: `CREATE /members/GYM-9999` as `auth = { uid: "spoof", token: { email: "codeverse627@gmail.com", email_verified: false } }`.
4. **Self-Assigned Admin Escalation**: `CREATE /admins/attackerUid` as non-admin user trying to add themselves to `/admins`.
5. **Shadow / Ghost Field Injection**: `CREATE /members/GYM-2001` by admin including extra key `isSuperAdmin: true`.
6. **ID Poisoning**: `CREATE /members/../../etc/passwd` or 300-char ID failing `isValidId()`.
7. **Mismatched Member ID**: `CREATE /members/GYM-2002` with payload `memberId: "GYM-9999"`.
8. **Client-Forged Timestamp**: `CREATE /members/GYM-2003` with `createdAt: Timestamp(2020-01-01)`.
9. **Orphaned Attendance Record**: `CREATE /attendance/GHOST-1__2026-12-10` when `/members/GHOST-1` does not exist.
10. **Duplicate / Non-Canonical Attendance ID**: `CREATE /attendance/randomId123` for `memberId: "GYM-1001"`, `date: "2026-12-10"` (must match `GYM-1001__2026-12-10`).
11. **Value Poisoning on Update**: `UPDATE /members/GYM-1001` changing `monthlyFee` to `"free"` (string) or `-500`.
12. **Immutable Field Tampering**: `UPDATE /members/GYM-1001` attempting to change `createdAt` or `createdBy`.
