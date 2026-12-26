# SkyNet Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Identity & Verification**: Every write operation requires a signed-in user with a verified email (`request.auth != null && request.auth.token.email_verified == true`).
2. **PII Isolation**: Private settings and `email` live strictly under `/users/{userId}/private/{docId}` and are readable/writable only by `userId`. `/users/{userId}` holds only public non-PII fields (`name`, `handle`, `bio`, `avatar`, `status`).
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `senderId`, `authorId`, and `createdAt` cannot be modified after creation. All `createdAt` / `updatedAt` fields must equal `request.time`.
4. **Master Gate Membership**: Room messages under `/rooms/{roomId}/messages/{messageId}` require the parent room to exist and be either `privacy == 'public'`, owned by the caller, or have a membership document under `/rooms/{roomId}/members/{request.auth.uid}`. Direct messages under `/dmThreads/{threadId}/messages/{messageId}` require `request.auth.uid` to be inside the parent `/dmThreads/{threadId}.participantIds` array (strictly size 2).
5. **Action-Based Updates & No Ghost Fields**: Every `create` verifies `hasAll` + `hasOnly`. Every `update` wraps `isValid[Entity](incoming())` and uses `incoming().diff(existing()).affectedKeys().hasOnly([...])`.
6. **Bounded Strings & Arrays**: Every string enforces `.size()` limits; arrays (`blockedUsers`, `pinnedChats`, `pinnedRooms`, `pollOptions`, `participantIds`) enforce `.size() <= MAX` and first-element type validation when non-empty.
7. **Secure List Queries**: Every `allow list` validates `resource.data` directly (e.g., `privacy == 'public'`, `isPublic == true`, `ownerId == request.auth.uid`, or `request.auth.uid in resource.data.participantIds`).

## 2. The "Dirty Dozen" Attack Payloads
1. **Identity Spoofing (Room Create)**: User A creates `/rooms/r1` with `ownerId: "user-b"`. Expected: `PERMISSION_DENIED`.
2. **Shadow Field Injection (User Public)**: User A creates `/users/user-a` with extra ghost field `isAdmin: true`. Expected: `PERMISSION_DENIED`.
3. **PII Leak (Private Settings Read)**: User B attempts `get` on `/users/user-a/private/settings`. Expected: `PERMISSION_DENIED`.
4. **Unverified Email Write**: User with `email_verified: false` tries to create a story. Expected: `PERMISSION_DENIED`.
5. **Timestamp Forgery**: User A creates `/rooms/r1/messages/m1` with client-picked `createdAt` instead of `serverTimestamp()`. Expected: `PERMISSION_DENIED`.
6. **ID Poisoning**: User A tries to write `/rooms/` with a 200-char or invalid-char ID (`"bad/id$!"`). Expected: `PERMISSION_DENIED`.
7. **Cross-Author Message Edit**: User B tries to edit `text` on User A's room message. Expected: `PERMISSION_DENIED`.
8. **Cross-Author Message Delete**: User B tries to delete User A's room message or DM message. Expected: `PERMISSION_DENIED`.
9. **DM Eavesdropping**: User C (not in `participantIds`) tries to read `/dmThreads/t1/messages/m1`. Expected: `PERMISSION_DENIED`.
10. **DM Array Bloat**: User A tries to create `/dmThreads/t2` with 3 participants. Expected: `PERMISSION_DENIED`.
11. **Value Poisoning on Update**: User A updates `bio` on `/users/user-a` with a 5,000-character string. Expected: `PERMISSION_DENIED`.
12. **Blanket Query Scraping**: User B tries to list `/rooms` without filtering `privacy == 'public'` (hitting a private room owned by User A). Expected: `PERMISSION_DENIED`.

## 3. Master Source of Truth Map
- `/users/{userId}`: Self-owned public profile (`uid == userId`).
- `/users/{userId}/private/{docId}`: Self-owned private settings (`ownerId == userId`).
- `/rooms/{roomId}`: Parent room document; governs `privacy`, `ownerId`, and subcollections.
- `/rooms/{roomId}/members/{memberId}`: Derived from parent room; grants private room access.
- `/rooms/{roomId}/messages/{messageId}`: Derived from parent room & sender UID.
- `/userChats/{userId}/threads/{threadId}`: Self-owned inbox summary.
- `/dmThreads/{threadId}`: Parent DM document (`participantIds` size 2).
- `/dmThreads/{threadId}/messages/{messageId}`: Derived from parent DM thread `participantIds`.
- `/stories/{storyId}`: Self-authored public story card.
