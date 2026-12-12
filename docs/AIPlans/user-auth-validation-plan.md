# Plan: User Feature zod Validation + User/Auth Runtime Validation

Goal: bring the `user` feature up to the project's validation standard (zod DTOs + `validate` middleware — it's the only feature with **zero** schemas today), fix the two known `refreshTokenFn` bugs surfaced by the post plan's validation run, then runtime-validate every `user` and `auth` API with a dedicated smoke-test script (same approach as `scripts/smoke-test.mjs` for posts/comments: live Mongo/Redis/localstack, cookie jar, OTPs read from Redis, Mongo probes where the API response is cached or async).

> Current state (2026-12-05): auth already has zod DTOs on all 10 routes (post plan, todos 14–16) and passed the runtime smoke (73/74). The user module has 3 routes, all `authGuard`-only — `POST /user/generate-presigned-url` reads `req.body.{fileName, contentType}` **completely unvalidated** (the controller destructures the raw body). The other two routes (multer upload / delete picture) carry no JSON body, so no schema applies to them.
>
> Google OAuth context (user, 2026-12-05): `GOOGLE_WEB_OAUTH_CLIENT_ID` is set in `.env` (was a placeholder); the client's authorized JavaScript origins / redirect URIs are `localhost:4200` (the FE). A real client ID lets the server *verify* idTokens but does not let a test *mint* one — a valid `idToken` only comes from a real Google sign-in on the FE.
>
> **Status (2026-12-05): DONE — 54/54 checks pass** (`node scripts/smoke-test-user-auth.mjs`). Validation surfaced one environment (not code) issue: the localstack lambda had **no env vars**, so its URL fallback (`http://localhost:4566`) diverged from the app's `.env` (`http://localhost.floci.io:4566`) — both the service and the lambda write `profilePicUrl`, and the value flip-flopped depending on which write landed last (same key, different host). Fixed with `aws … lambda update-function-configuration … --environment "Variables={AWS_ENDPOINT_URL=http://localhost.floci.io:4566}"` (code unchanged, `CodeSha256` identical) + a direct-invoke probe; the convergence check then passed. Dev server restarted mid-plan to pick up the new code and `.env`.

## Decisions

1. **Only one user route needs a schema**: `POST /user/generate-presigned-url` (JSON body). `upload-profile-picture` is multipart (multer owns parsing; a missing file already → 400 `pictureNotProvided` from the service) and `delete-profile-picture` has no body/params/query.
2. **Profile-pic DTO mirrors the post module's** `presigned-attachment.dto.ts` (same shape, barrel, route wiring) — consistent house style.
3. **contentType allowlist — all common image formats** (user decision): `image/jpeg, image/png, image/webp, image/gif, image/avif, image/bmp, image/tiff, image/x-icon`. `image/svg+xml` deliberately **excluded** (stored-XSS vector when rendered inline). ("jpg" is the `image/jpeg` mime.)
4. **Both known auth bugs are fixed** (user decision) — see Phase 2. Old error paths elsewhere untouched: service errors keep their original status codes; only validation failures get 422 + `errors`.
5. **Rate limiter design bug documented only**: the login counter decrements after *successful* logins (failures never touch it) and `Number(cachedAttempt) ?? 5` starts at 0 — it can never fire. Fixing only the `??` would 429-lock users after 5 successful logins/3min (worse); the proper fix (count failures, reset on success) is a separate change.
6. **login-with-google**: negative path always (invalid `idToken` → 403 `'invalid google token'` — `verifyGoogleToken`'s catch wraps it; the 400 `invalidGoogleToken` constant is only thrown when the payload is falsy, which doesn't happen in practice); the happy path runs **only if** `GOOGLE_TEST_IDTOKEN` is set in the environment (a real token pasted from the FE sign-in at `localhost:4200`).
7. No multer `fileFilter` on the direct-upload route (user decision — kept out of scope; noted as a future improvement).

## Todo — Phase 1: zod on the user feature

- [x] 1. `src/app/user/dto/presigned-profile-pic.dto.ts` — `PresignedProfilePicSchema`: `fileName` (1–200 chars, no `/`, `\`, `..`), `contentType` enum per decision 3; export inferred type. ✔ Done
- [x] 2. `src/app/user/dto/index.ts` — new barrel. ✔ Done
- [x] 3. `src/app/user/route.ts` — `POST /generate-presigned-url` gets `authGuard → validate({ body: PresignedProfilePicSchema })` (multer / delete routes untouched). ✔ Done
- [x] 4. `npm run build` (tsc) compiles with no errors. ✔ Done

## Todo — Phase 2: auth bug fixes (refresh-token API correctness)

- [x] 5. `src/app/auth/service/auth.service.ts` — `refreshTokenFn`: ✔ Done
  - wrap `jwt.verify` in try/catch → operational `AppError("invalid refresh token", 401, true)` instead of a non-operational 500 (missing/garbage token today → "Something went wrong").
  - re-sign from `{ id: payload.id, name: payload.name }` (tokens carry `{id, name}` claims — the old `payload.sub` / `payload.userName` produced tokens with **no `id`**, which 500'd any write route using `req.user.id`).
- [x] 6. Restart the dev server (also picks up the new `GOOGLE_WEB_OAUTH_CLIENT_ID` in `.env`). ✔ Done

## Todo — Phase 3: runtime validation script

- [x] 7. `scripts/smoke-test-user-auth.mjs` — self-contained (same helpers pattern as the post/comment script: `CookieJar`, Redis OTP reads, Mongo probes, plan-item-tagged checks), covering: ✔ Done (54 checks)

**Auth (all 10 routes):**
- `POST /auth/register` — 201 + `_id`; 409 duplicate; 422 multi-issue body.
- `POST /auth/verify-account` — 200 (OTP from Redis `otp:<userId>`); 400 `userAlreadyVerified`; 400 `invalidCode` (wrong code); 404 `otpExpired` (Redis key deleted first).
- `POST /auth/login` — 200 + tokens + `access_token`/`refresh_token` cookies; 404 unknown email; 403 `invalidPassword`; 403 `userNotVerified` (login before verify).
- `POST /auth/send-otp` — 200 + new OTP overwrites the old Redis key; 404 unknown email.
- `POST /auth/reset-password` — **full flow**: register → send-otp → reset-password → login with the *new* password → 200; 400 `invalidCode` (wrong code).
- `POST /auth/login-with-google` — invalid `idToken` → 403 `'invalid google token'`; happy path only when `GOOGLE_TEST_IDTOKEN` is set.
- `POST /auth/refresh-token` — 200 + new tokens **with an `id` claim that works on a write route** (proves the Phase 2 claim fix); missing token → **401** (proves the wrap fix).
- `POST /auth/enable-2-step-verification` + `verify-2-step-activation` + `verify-2-step-login` — full 2FA cycle (code read from `2-step-verification:<email>`); 400 `invalidCode` on activation.

**User (all 3 routes):**
- `POST /user/generate-presigned-url` — 200 `{ data: { url } }` containing `users/<userId>/`; 422 for bad `contentType` (e.g. `application/pdf`), `..` in `fileName`, missing fields (the new schema); PUT the file to localstack → 200 → lambda sets `profilePicUrl` (polled via Mongo — there is no user read endpoint).
- `POST /user/upload-profile-picture` — multipart `FormData` + PNG blob → 201 → `profilePicUrl` updated in Mongo (service + lambda both write it); missing file field → 400 `pictureNotProvided`.
- `DELETE /user/delete-profile-picture` — 200 → `profilePicUrl` cleared in Mongo + S3 object gone (`HeadObject` → 404); repeat delete → 400 `noPictureForProvidedUserId`.

- [x] 8. Run the script, fix what it surfaces (test-side vs code-side reported transparently), check off this Validation section. ✔ Done — one env-side issue surfaced (lambda `AWS_ENDPOINT_URL` missing → URL host divergence, fixed via `update-function-configuration`, see status note); all other checks passed on the first run.

## Validation

- [x] 1. `npm run build` (tsc) compiles with no errors. ✔ Done
- [x] 2. Auth happy paths: register → verify → login → refresh-token (usable claims) → 2FA cycle → send-otp → reset-password → login with new password. ✔ Done (ua#2a–2o: refreshed token carries `{id, name}` and creates a post — 201; 2FA-issued token likewise)
- [x] 3. Auth negative paths: 404 / 403 / 400 / 409 / 422 cases above; `refresh-token` without a token → 401. ✔ Done (ua#3a–3o, incl. missing + garbage refresh token → 401)
- [x] 4. User happy paths: presigned URL → localstack PUT → lambda `profilePicUrl`; multer upload → 201; delete → 200 + S3 object removed. ✔ Done (ua#4a–4k, incl. `profilePicUrl` stable after the lambda event and still `""` 3s after delete — the lambda's `ObjectRemoved` guard)
- [x] 5. User negative paths: 422 schema rejections on `generate-presigned-url`; 400 `pictureNotProvided`; 400 `noPictureForProvidedUserId`. ✔ Done (ua#5a–5f, incl. `image/svg+xml` rejected)
- [x] 6. login-with-google negative path (403 `'invalid google token'`); happy path documented as requiring `GOOGLE_TEST_IDTOKEN`. ✔ Done (ua#6a/b pass; ua#6c skipped — env var not set)

## Out of scope / observations to document

- Rate-limiter design bug (decision 5) — proper fix counts failures and resets on success.
- `POST /auth/register` response includes the created user doc with the **hashed password** in `data`.
- Multer disk-storage temp files are never cleaned up (`fs.readFileSync(picture.path)` reads them, nothing unlinks).
- The multer upload route and the lambda both write `profilePicUrl` / delete the old S3 object. Now the same URL (the lambda env fix above); the lambda's *own* old-key delete is a redundant, idempotent, error-logged path that the smoke test doesn't exercise directly — the service deletes the old object itself in the multer flow.
- The lambda's `MONGO_URI` env is also unset — it writes via its code fallback (`…cluster0.jnv4jxe.mongodb.net`), which happens to be the same Atlas cluster/db the app reads; worth setting explicitly if the project's `MONGODB_URL` ever changes.
- New finding (2026-12-06): a **Windows user-level env var** `AWS_ENDPOINT_URL=http://localhost:4566` (used for localstack tooling) beats `.env`'s `http://localhost.floci.io:4566` because dotenv does not override pre-existing vars. The app then writes `localhost:4566` URLs while the lambda (env fixed earlier) writes `floci.io` ones → `profilePicUrl` flip-flops between the two (ua#4f caught it). Start the dev server with `$env:AWS_ENDPOINT_URL='http://localhost.floci.io:4566'; npm run dev`, or remove/rename the user-level env var, to keep service and lambda writes converged.

## Todo — follow-up: profile features + relationship checks (2026-12-06)

> Context: the friend-request system (create/accept/decline/cancel/block/unblock/unfriend/friend-list/`getUserById`) was added to the user module after this plan's original scope — its endpoints get their **first runtime validation** in this follow-up. New user features requested: update profile, `isPrivateProfile` (db-design), and user suggestions (friends-of-friends + newest backfill, user decision). The block/privacy guards themselves live in the post/comment plans' follow-ups.
>
> Status update (2026-12-06): follow-up **implemented and runtime-validated** — todos 9–17 checked, `npm run build` clean, smoke `scripts/smoke-test-user-auth.mjs` → **98/98** (ua#F2/F3/F4 sections are the new checks).

- [x] 9. `src/app/user/interface/user.interface.ts` + `src/app/user/model/user.model.ts` — `isPrivateProfile?: boolean` / `{ type: Boolean, default: false }` (db-design field). ✔ (documents created before the field simply read as `false`; `{isPrivateProfile: true}` queries don't match them)
- [x] 10. `src/app/user/errors.ts` — add `privateProfile` (403, "This profile is private. Only friends can view their posts.") and `userNameAlreadyTaken` (409); the existing `userBlocked` (403) is reused by the post/comment guards. ✔
- [x] 11. `src/app/user/repository/user.repository.ts` — `findByUserName(userName)` (app-level uniqueness check, same pattern as register's email check — no DB unique index exists for `userName`). ✔
- [x] 12. `src/app/user/repository/friend-list.repository.ts` — `findFriendsOfFriends(friendIds, excludeIds, limit)`: aggregation `$match userId ∈ friendIds, friendId $nin exclude` → `$group by friendId, mutualFriends: $sum 1` → `$sort mutualFriends desc` → `$limit` (ObjectIds cast explicitly for the pipeline). ✔ (repo also got `@injectable()` — it was a plain class despite being registered in the container)
- [x] 13. `src/app/user/service/user.service.ts` — relationship check methods (used by the post/comment modules via DI): ✔ (all five; post/comment services inject `TOKENS.UserService`)
  - `areFriends(a, b)` — one `findOne({userId: a, friendId: b})` (rows are 2-directional).
  - `isBlockedEitherDirection(a, b)` — `$or` on both directions (same pattern as `createFriendRequest`).
  - `getBlockedEitherDirectionIds(user)` — rows where the user is either side → the other side's ids.
  - `assertCanViewAuthorPosts(requesterId, authorId)` — self → pass; author missing/deleted → 404 `userNotExist`; blocked-either → 403 `userBlocked`; `isPrivateProfile` && !friends → 403 `privateProfile`.
  - `getInvisibleAuthorIds(requesterId)` — blocked-either ∪ (private ∧ ¬friend) → the feed's `$nin` set.
- [x] 14. `src/app/user/dto/update-profile.dto.ts` — `UpdateProfileSchema`: optional `userName` (trim 2–20), `gender` (nativeEnum), `phoneNumber` (trim 11), `isPrivateProfile` (boolean), refined to require at least one field; `suggestion-query.dto.ts` — `SuggestionQuerySchema`: coerced `limit` 1–50 default 10. Both in the `dto/index.ts` barrel. ✔
- [x] 15. `src/app/user/service/user.service.ts` — `updateProfile(userId, dto)`: userName taken (and not self) → 409; update via repository; privacy change → `delByPrefix("GET:/api/post")` (cached feeds of other users would otherwise keep serving the old visibility up to the 60s TTL); response re-read via `getUserById` (already excludes `password`/`FCMTokens`). ✔
- [x] 16. `src/app/user/service/user.service.ts` — `getSuggestions(requesterId, {limit})`: friends-of-friends ranked by mutual count, excluding self / friends / blocked-either / pending requests; backfill with newest verified non-deleted users; response `{ suggestions: [{...user, mutualFriends}], total }`. ✔
- [x] 17. `src/app/user/controller/user.controller.ts` + `src/app/user/route.ts` — `PATCH /user/profile` and `GET /user/suggestions` (`authGuard` + `validate`), both declared before the catch-all `GET /:userId`. ✔ (ua#F4a proves `GET /user/suggestions` isn't shadowed — a shadowed route would 422 on "suggestions")

## Validation — follow-up (profile + friends)

- [x] 1. `npm run build` (tsc) compiles with no errors. ✔ (one latent type error surfaced and was fixed: `post.model.ts` used the untyped `model("Post", schema)` overload whose inferred query-helper generics clash with `AbstractRepository`'s `Model<IPost>` — switched to the typed `model<IPost>("Post", schema)` form used by the user/comment models)
- [x] 2. Friend system (first runtime validation of the existing endpoints): request → accept → friend-list; reverse request auto-accepts; decline/cancel; block → 400 already-blocked; blocked pair cannot request (403); unblock; unfriend → 400 on repeat; self request/block → 400; `GET /user/:userId` → 200 without `password`/`FCMTokens`; unknown id → 404; invalid id → 422. ✔ (ua#F2b–F2z + F2u–F2w — 25 checks, all green; also covered: duplicate pending request → 409, request-after-unblock → 201, block-removes-friendship both directions)
- [x] 3. Update profile: happy (200, sanitized response); userName taken → 409; empty body → 422; short userName → 422; `isPrivateProfile` toggle visible via `GET /user/:userId`. ✔ (ua#F3a–F3i — 9 checks; also: keeping one's own userName → 200 not 409, `password` field stripped → 422 and original password still logs in)
- [x] 4. Suggestions: A↔B, B↔C friends + A blocks X → A sees C with `mutualFriends: 1`, never B/X/self; friendless user still gets newest-user backfill. ✔ (ua#F4a–F4g — includes limit boundary and backfill ranking; limits above 50 are now accepted and clamped to 50)
- No user profile read / update endpoints exist (future feature).
- Google happy path needs a real idToken from the FE sign-in at `localhost:4200`.
