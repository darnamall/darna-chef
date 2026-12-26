# DARNA CHEF — Security Specification

## 1. Data Invariants
- Private user data (`userProfiles/{userId}` and its subcollections `pantryItems`, `pantryTransactions`, `shoppingItems`, `mealPlans`) is strictly isolated to `request.auth.uid == userId`.
- `pantryTransactions` are append-only immutable audit logs; updates and deletes are denied.
- `communityRecipes` contain zero PII (only `authorUid` and `authorName`).
- Variations create a new `communityRecipes` document referencing `originalRecipeId` and `originalAuthorName`; non-authors cannot modify an author's recipe content.
- `createdAt`, `ownerId`, `authorUid`, and `originalRecipeId` are immutable after creation.
- All timestamps (`createdAt`, `updatedAt`) must equal `request.time`.
- All document IDs match `^[a-zA-Z0-9_-]{1,128}$`.
- All string and array fields enforce explicit size bounds.

## 2. Adversarial Payloads Blocked
1. Spoofed `ownerId` inside `/userProfiles/{alice}/pantryItems/{id}` created by Bob -> DENIED.
2. Shadow field `isAdmin: true` on `userProfiles/{alice}` -> DENIED by `hasOnly`.
3. Oversized 1MB `chefName` string -> DENIED by `.size() <= 40`.
4. Poisoned document ID with slashes/junk chars > 128 bytes -> DENIED by `isValidId`.
5. Client-forged `createdAt` backdated timestamp -> DENIED by `== request.time`.
6. Modifying another user's `communityRecipes` title/ingredients -> DENIED by author check + `affectedKeys().hasOnly(...)`.
7. Deleting or altering a `pantryTransactions` audit entry -> DENIED (`allow update, delete: if false`).
8. Unbounded `savedRecipeIds` array > 100 items -> DENIED by `.size() <= 100`.
9. Non-owner `list` query on another user's `pantryItems` -> DENIED by `userId == request.auth.uid`.
10. Unauthenticated write to `communityRecipes` -> DENIED by `isSignedIn()`.
11. Reading another user's `userProfiles/{alice}` -> DENIED by `isOwner(userId)`.
12. Fake `rating` = 999 on `communityComments` -> DENIED by `rating >= 1 && rating <= 5`.

## 3. Recipe Suggestions & Owner Admin Invariants
- Owner Admin authorization requires EITHER `request.auth.token.email_verified == true && request.auth.token.email == 'mmzhoussem@gmail.com'` OR an existing `/admins/{uid}` document.
- `/admins/{adminUid}` is strictly read-own-only (`allow list, create, update, delete: if false;`) — users cannot enumerate admins or grant themselves privileges.
- `/recipeSuggestions/{suggestionId}` isolates `submitterEmail` and full suggestion records strictly to `submitterUid == request.auth.uid` or `isOwnerAdmin()`.
- Creating a suggestion requires a verified signed-in user, `submitterUid == request.auth.uid`, `status == 'NEW'`, and forbids setting admin-only fields (`adminNotes`, `aiAnalysis`, `repairPrompt`, `repairPromptUpdatedAt`, `duplicateOfRecipeId`, `approvedRecipeId`, `finalDecision`).
- Updating or deleting a suggestion is restricted strictly to `isOwnerAdmin()`, preserving immutable `submitterUid` and `createdAt`.
- Backend routes (`/api/admin/status`, `/api/admin/analyze-suggestion`) independently verify the Firebase ID token signature (RS256 against Google SecureToken x509 certs), issuer, audience, expiry, and `email_verified === true && email === 'mmzhoussem@gmail.com'`.

