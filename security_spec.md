# Security Specification — Superstar Broadcast Hub Firestore Rules

## 1. Data Invariants
1. **Strict PII Isolation (Split Collection Strategy)**: Email addresses, provider metadata, `loginCount`, and `lastLoginAt` live exclusively under `/users/{userId}` and `/users/{userId}/loginEvents/{eventId}`. Only the verified owner (`request.auth.uid == userId`) or a verified admin (`isAdmin()`) may read `/users/{userId}`. Non-PII creator cards (`/publicProfiles/{userId}`) contain zero PII (`displayName`, `tagline`, `bio`, `favoriteTopic`, `avatarColor`, `links`, `role`, `isPublic`, `profileCompleted`).
2. **Identity Integrity**: Every document created or updated under `/users/{userId}`, `/users/{userId}/loginEvents/{eventId}`, and `/publicProfiles/{userId}` requires `request.auth.token.email_verified == true` and binds `data.uid == request.auth.uid == userId`. Users cannot spoof another user's UID or change `uid` / `createdAt` after creation.
3. **Privilege Separation (No Self-Assigned Admin)**: Regular users cannot set `role == 'admin'` in `/publicProfiles/{userId}` and cannot write to `/admins/{userId}` unless they match the bootstrapped verified admin (`request.auth.token.email == 'apollolenior@gmail.com' && request.auth.token.email_verified == true`) or an existing verified admin doc.
4. **Master Gate & Atomic Account Login**: Creating a login event at `/users/{userId}/loginEvents/{eventId}` requires `existsAfter(/databases/$(database)/documents/users/$(userId))`, guaranteeing no orphaned login events exist without a parent `/users/{userId}` record. Login events are append-only (`allow update, delete: if false;`).
5. **Temporal Integrity & Bounded Volumetric Shapes**: All `createdAt`, `updatedAt`, `lastLoginAt`, and `loggedInAt` timestamps must equal `request.time`. All strings, enums, hex colors, and URL maps are strictly bounded using the exact `minLength`/`maxLength`/`pattern` constraints from `firebase-blueprint.json`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Write**: Writing to `/users/userA` or `/publicProfiles/userA` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoofing**: Writing with `auth.uid == 'userA'`, `auth.token.email == 'apollolenior@gmail.com'`, `auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: Authenticated `userB` calling `get` on `/users/userA` -> `PERMISSION_DENIED`.
4. **Blanket User List Scraping**: Authenticated `userB` calling `list` on `/users` or `/publicProfiles` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: Authenticated `userA` creating `/publicProfiles/userB` or setting `data.uid = 'userB'` inside `/publicProfiles/userA` -> `PERMISSION_DENIED`.
6. **Self-Assigned Admin Escalation**: Authenticated `userA` writing `/admins/userA` or setting `role: 'admin'` in `/publicProfiles/userA` -> `PERMISSION_DENIED`.
7. **Shadow / Ghost Field Injection**: Authenticated `userA` adding `isVerified: true` or `tier: 'superadmin'` to `/publicProfiles/userA` or `/users/userA` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering (`createdAt` / `uid`)**: Authenticated `userA` modifying `createdAt` or `uid` on update of `/users/userA` or `/publicProfiles/userA` -> `PERMISSION_DENIED`.
9. **Spoofed Client Timestamp**: Sending a backdated timestamp instead of `request.time` for `createdAt`, `updatedAt`, `lastLoginAt`, or `loggedInAt` -> `PERMISSION_DENIED`.
10. **Volumetric Resource Poisoning**: Sending a 500-character `displayName` (`maxLength: 40`), 5000-character `bio` (`maxLength: 160`), invalid hex `avatarColor` (`'red'`), or invalid document ID (`'bad/id..!'`) -> `PERMISSION_DENIED`.
11. **Orphaned Login Event**: Creating `/users/userA/loginEvents/evt1` without an existing or atomic batched `/users/userA` document -> `PERMISSION_DENIED`.
12. **Audit Log Tampering**: Attempting to `update` or `delete` an existing `/users/userA/loginEvents/evt1` entry -> `PERMISSION_DENIED`.
