# Plan: Post Feature (CRUD) + Auth Routes Wiring (zod validation included)

Goal: implement the Post flow (create / read / update / soft-delete) following the same structure as the `user` and `auth` features (DI via tsyringe + `TOKENS`, repository pattern on top of `src/lib/db/abstract.repository.ts`, zod-validated DTOs, `AppError` errors, `{ message, success, data }` responses, `authGuard`), and expose the already-implemented `AuthService` methods that have no controller/route yet.

> Scope update (2026-12-03): zod request validation added per user request (zod v4.6.7 already installed; used in `src/lib/config/env.ts`).
>
> Status update (2026-12-03 03:50Z): implementation is **complete** — all todos below are checked. `npm run build` (tsc) passes with zero errors after two fixes during implementation: (1) `req.params.id` cast to `string` for Express 5 types, (2) counter fields in `IPost` made optional (mongoose schema defaults supply them at runtime). Remaining: runtime smoke tests (need live MongoDB/Redis).
> Ask the user to change from plan mode to build mode in kilo code to edit/add plans
>
> Scope update (2026-12-05): follow-ups broken into todos below — (a) post read caching (`withCache` + invalidation), (b) presigned URLs for post attachments (post-first flow), (c) `lambda/` extension for `posts/` S3 events. Comments now have their own plan: `comment-plan.md`. The unchecked Validation items below are intentionally left as-is (user will test later).
>
> Correction (2026-12-05): the shipped `src/lib/validation/validate.ts` only parses `req.body` and throws 400 — it diverged from checked item 3's documented `{ body?, query?, params? }` / 422 form. The comment plan's Phase 0 upgrades it and rewires the post routes to the object form.
>
> Status update (2026-12-05 #2): follow-ups **implemented** — todos 18–28 checked and "Validation — follow-ups" item 1 passes. Prerequisite pulled forward from the comment plan (Phase 0 steps 1–2): `validate` upgraded to the object form (back-compat: plain schema = body, auth routes untouched) and the post routes rewired — `withCache` attaches to the GET routes, which were non-functional while params/query schemas were validated against an empty body. Runtime/localstack checks remain unchecked (need live Mongo/Redis/localstack).
>
> Validation update (2026-12-05 #3): runtime validation **complete and passing** — Validation items 2–5 and follow-up Validation items 2–5 are all checked, run via `scripts/smoke-test.mjs` against live Mongo/Redis/localstack (73/74 checks pass; the single "failure" is the deliberate probe of the pre-existing `refreshTokenFn` claim bug — see Out of scope). Two bugs were found **and fixed** during validation:
> 1. **Express 5 `req.query` is a getter-only accessor** — the `validate` middleware's plain assignment threw `TypeError: Cannot set property query ... which has only a getter` and 500'd every route with a query schema (list endpoints, `?limit=500` cases, comment reads). Fixed by redefining the property with `Object.defineProperty`. The earlier note "Verified Express 5 allows req.query assignment at runtime" was wrong.
> 2. **Lambda cap filter off-by-one** — `"attachments.10": { $exists: false }` matches with ≤ 10 items, so the 11th object was still pushed (verified live: 11 attachments). Fixed to `"attachments.9"` + atomic `$push { $each, $slice: 10 }` race guard, then redeployed to localstack (`lambda/` sources had been removed from disk after the first deploy — recreated, zipped via tar, `update-function-code`, `update-function-configuration --timeout 15`, re-applied `notification.json`). Cap re-verified: 10 objects → length 10, 11th ignored.
>
> Scope update (2026-12-06): added `GET /post/me` to meet the assignment requirement to retrieve posts created by the logged-in user. It uses the authenticated ID (no client-supplied user ID), existing pagination and per-user cache. Build/runtime verification status is recorded in the endpoint follow-up below.

## Decisions

1. **Soft delete**: `DELETE /post/:id` sets `isDeleted: true` (matches db-design). `AbstractRepository.delete` (hard delete) stays unused.
2. **Attachments**: post attachments are added only through the presigned S3 upload flow after creating the post. Create/update DTOs do not accept attachment URLs; the S3 event Lambda appends uploaded object URLs to the post.
3. **Ownership**: only the post author may update/delete → `403` AppError otherwise.
4. **Constraints**: `allowComments` in Post disables the ability of users to comment (default is true).
5. **Indexing**: index for listing `({ userId: 1, createdAt: -1 }, { isDeleted: 1, createdAt: -1 })` on the Post schema.
6. **Reads** filter `isDeleted: { $ne: true }` and populate author (`userName`, `profilePicUrl`).
7. **Pagination**: `GET /post?page=1&limit=10`, sorted `createdAt: desc`.
8. **zod validation**: single reusable `validate` middleware + zod schemas per DTO; schemas live in the existing `dto/` files and export inferred types so service/controller signatures stay unchanged. Validation failures → `AppError` 422 with per-field details.
9. Caching (`withCache`) and `commentsCount`/`reactionsCount` maintenance (comment/reaction modules) remain **out of scope**.

## Todo — zod validation layer

- [x] 1. `src/lib/error/error.ts` — `AppError` gains optional 4th constructor arg `details?: unknown` (public field).
- [x] 2. `src/lib/error/error.handler.ts` — operational branch includes `errors: err.details` when defined; other responses unchanged.
- [x] 3. `src/lib/validation/validate.ts` — `validate({ body?, query?, params? })` middleware; parses and writes back (defaults/coercion), collects zod issues into `[{ path, message }]`, throws `AppError("Validation failed", 422, true, issues)`. ~~Verified Express 5 allows `req.query` assignment at runtime~~ **Correction (2026-12-05 validation run):** Express 5 defines `req.query` as a getter-only accessor — plain assignment throws; the middleware now redefines the property with `Object.defineProperty` instead.

## Todo — Post CRUD

- [x] 4. `src/app/post/interface/post.interface.ts` — `attachments?: string[]`, `isDeleted?: boolean` added; `commentsCount`/`reactionsCount`/`allowComments` made optional (mongoose defaults; required by `AbstractRepository.create` typing). Barrel kept.
- [x] 5. `src/app/post/model/post.model.ts` — `attachments: [String] default []`, `isDeleted: Boolean default false`, `TPostDoc` export, both indexes added.
- [x] 6. `src/app/post/dto/` — `create-post.dto.ts` (content 1–200 after trim, attachments ≤10 URLs, allowComments bool), `update-post.dto.ts` (`CreatePostSchema.partial()`), `post-id.params.dto.ts` (24-hex regex), `post-query.dto.ts` (`page`/`limit` coerced, defaults 1/10; service caps effective limit at 50), `index.ts` barrel.
- [x] 7. `src/app/post/errors.ts` — `postNotExist` (404), `notPostOwner` (403).
- [x] 8. `src/app/post/repository/post.repository.ts` — `@injectable()` + `super(Post)` kept; `findById` (filters `isDeleted: { $ne: true }`, populates `userId` → `userName profilePicUrl`), `findMany` (same filter, `createdAt: -1`, skip/limit, `countDocuments`, returns `{ items, total }`), `softDelete` (`findOneAndUpdate` `{ isDeleted: true }`, `{ new: true }`). `AbstractRepository` untouched.
- [x] 9. `src/app/post/service/post.service.ts` — `@inject(TOKENS.PostRepository)`; `create` (spreads DTO + `userId` cast for ObjectId typing), `update`/`delete` (fetch → `postNotExist` → author check via private `getAuthorId` handling both populated doc and raw ObjectId → `notPostOwner`), `getPost`, `getPosts` (defensive `Math.min(limit, 50)`).
- [x] 10. `src/app/post/controller/post.controller.ts` — `@inject(TOKENS.PostService)`; arrow handlers with try/catch → `next(error)`; `req.params.id as string` (Express 5 params typing), `req.query as PostQueryDto` (already coerced by middleware).
- [x] 11. `src/app/post/route.ts` — named `postRouter`, controller resolved from container; `POST /` (body: CreatePostSchema), `GET /` (query: PostQuerySchema), `GET /:id` + `PATCH /:id` (params + body) + `DELETE /:id` (params) — all behind `authGuard` + `validate`.
- [x] 12. `src/route.ts` — `router.use('/post', postRouter)` wired (commented line replaced).
- [x] 13. DI — verified: `PostController`/`PostService`/`PostRepository` were already registered in `src/lib/di/container.ts`; no changes needed.

## Todo — Auth wiring

- [x] 14. `src/app/auth/dto/` — all converted to zod schemas with inferred type exports (signatures unchanged): `RegisterSchema` (userName 2–20, email, password ≥8, phone 11, gender enum), `LoginSchema`, `VerifyAccountSchema`/`TwoStepSchema` (6-digit code regex, matches `generateOTP`), `SendOtpSchema`, `ResetPasswordSchema` (newPassword ≥8), new `LoginWithGoogleSchema` (`idToken`), new `two-step.dto.ts`; `index.ts` barrel exports everything incl. `reset-password.dto`.
- [x] 15. `src/app/auth/controller/auth.controller.ts` — handlers added: `verifyAccount`, `sendOtp`, `resetPassword`, `loginWithGoogle` (returns `{ accessToken }`), `refreshToken` (reads `refresh_token` cookie, falls back to body, calls `refreshTokenFn`, sets cookies via `setCookies`), `enable2StepVerification`, `verify2StepActivation`, `verify2StepLogin` (sets cookies). `login` now uses `setCookies` (replaces manual `res.cookie`, stores refresh token) and returns `200 { message: "2-step verification code sent to your email" }` when tokens are undefined (2FA).
- [x] 16. `src/app/auth/route.ts` — all 8 new public routes added with matching `validate({ body: ... })`; `validate` also attached to existing `/register` and `/login`. `/refresh-token` has no body schema (token comes from cookie/body).
- [x] 17. `src/app/auth/repository/auth.repository.ts` — left untouched as planned.

## Validation

- [x] 1. `npm run build` (tsc) compiles with no errors. ✔ Done (after the two type fixes noted above).
- [x] 2. `npm run dev` smoke test — needs live MongoDB/Redis: ✔ Done (2026-12-05, `scripts/smoke-test.mjs` — 73/74)
  - [x] Register → verify-account → login (cookie flow) → create post → `GET /post` list → update own post → delete → `GET /post/:id` returns 404. ✔ (PATCH response echoes the pre-update doc — mongoose `findOneAndUpdate` default — content verified via re-read)
  - [x] Second user tries update/delete on someone else's post → 403. ✔
  - [x] `POST /api/auth/refresh-token` with the `refresh_token` cookie returns new tokens. ✔ (with caveat — see the `refreshTokenFn` claim bug in Out of scope)
  - [x] 2FA: `enable-2-step-verification` → `login` returns "code sent" → `verify-2-step-login` returns tokens. ✔
- [x] 3. Confirm `GET /post` hides soft-deleted posts and pagination (`?page=1&limit=10`) works; limits above 50 are accepted and return at most 50 results.
- [x] 4. Negative validation cases (expect 422 + `errors` array, no DB writes):
  - [x] `POST /post` with empty `content`, > 200 chars, or `attachments: ["not-a-url"]`. ✔
  - [x] `GET /post/abc` (invalid ObjectId). ✔
  - [x] `POST /auth/register` with bad email, short password, out-of-range `userName`. ✔ (3 issues in one `errors` array — plain-schema back-compat confirmed)
  - [x] `POST /auth/verify-account` with a 5-char `code`. ✔
- [x] 5. Confirm old error paths still return original status codes/messages (service errors unchanged; only validation failures carry `errors`). ✔ (`postNotExist` 404, `notPostOwner` 403, authGuard 403 "no token provided", login 404/403/409 all verified)

## Todo — Follow-up: post read caching (withCache + invalidation)

- [x] 18. `src/pkg/cache/cache.interface.ts` + `src/pkg/cache/redis.ts` — add `delByPrefix(prefix: string): Promise<number>` implemented with `SCAN` (cursor loop, `MATCH "${prefix}*"`, batch `DEL`) — never `KEYS` in production.
- [x] 19. `src/lib/cache/withCache.ts` — only cache successful responses: inside the wrapped `res.json`, skip `cacheProvider.set` when `res.statusCode >= 400` (today the global error handler's `res.status(...).json(...)` would get cached under the `GET:...` key — a cached 404/422). Keep the `X-Cache: HIT/MISS` headers and the `${method}:${originalUrl}` key scheme (per-page keys come free from the query string).
- [x] 20. `src/app/post/route.ts` — `GET /` and `GET /:id` get `authGuard → withCache(60) → validate` (after `authGuard` so unauthenticated requests never populate the cache).
- [x] 21. `src/app/post/service/post.service.ts` — inject `@inject(TOKENS.CacheProvider) private readonly cacheProvider: RedisCacheProvider` and add a private `invalidatePostCache()` (`delByPrefix("GET:/api/post")`) called after create / update / softDelete. The comment module invalidates the same prefix so `commentsCount` changes don't serve stale caches (comment plan step 9).
  - Note: the lambda writes attachments straight to Mongo without cache invalidation → a new attachment may lag up to the 60s TTL on `GET /post/:id`; acceptable (lower the TTL if it matters).

## Todo — Follow-up: presigned URLs for post attachments (post-first flow)

Flow: create post → `POST /post/:id/attachments/presigned-url` per file → FE PUTs the file to S3 → S3 `ObjectCreated` event → lambda `$push`es the final URL into `attachments`. No PATCH needed; attachment URLs are not accepted on create/update DTOs.

- [x] 22. `src/app/post/dto/presigned-attachment.dto.ts` — `PresignedAttachmentSchema`: `fileName` (1–200 chars, no `/`, `\`, or `..`), `contentType` allowlist (`image/jpeg`, `image/png`, `image/webp`, `image/gif`, `video/mp4`); export inferred type; add to the `dto/index.ts` barrel.
- [x] 23. `src/app/post/service/post.service.ts` — `generateAttachmentPresignedUrl(postId, userId, dto)`: `postRepository.findById` (filters `isDeleted`) → `postNotExist`; author check via `getAuthorId` → `notPostOwner`; `cloudProvider.generatePresignedUrl({ mimetype: dto.contentType, originalname: dto.fileName }, `posts/${postId}`)` → return `{ url }`. Cloud provider injected via `@inject(TOKENS.CloudProvider)` (proper DI — not a direct singleton import like `UserService` does today).
- [x] 24. `src/app/post/controller/post.controller.ts` + `src/app/post/route.ts` — `POST /:id/attachments/presigned-url` behind `authGuard` + `validate({ params: PostIdParamsSchema, body: PresignedAttachmentSchema })`; controller responds `200 { message, success, data: { url } }`.

## Todo — Follow-up: lambda for post attachments (`lambda/index.mjs`)

- [x] 25. Event guard: only process records whose `eventName` contains `ObjectCreated` (e.g. `ObjectCreated:Put`); skip everything else. Today every record is treated as a profile-pic update, so an `ObjectRemoved:Delete` event would overwrite `profilePicUrl` with the URL of a deleted object.
- [x] 26. Prefix routing: `users/{userId}/…` → existing profile-pic logic unchanged; `posts/{postId}/…` → `posts.updateOne({ _id: ObjectId(postId), "attachments.10": { $exists: false } }, { $push: { attachments: `${AWS_URL}/${bucketName}/${newKey}` }, $set: { updatedAt: new Date() } })` — the `attachments.10` filter enforces the ≤10 cap from the DTO (`matchedCount === 0` → capped or missing post; report and exit 200). Invalid/missing ids keep the existing "Ignored key" 200 path.
  - **Correction (2026-12-05 validation run):** the `attachments.10` filter was off-by-one — with 10 items (indexes 0–9) index 10 doesn't exist yet, so the 11th object still got through (verified live). Shipped filter is now `"attachments.9": { $exists: false }` plus an atomic `$push { $each: [url], $slice: 10 }` race guard for concurrent events; redeployed and re-verified.
- [x] 27. Refactor `getUsersCollection()` → cached `getCollection(name)` (same singleton `clientPromise`) shared by the users and posts branches.
- [x] 28. `lambda/notification.json` — add a second `LambdaFunctionConfiguration` (`post-attachment-events`, same function ARN, `s3:ObjectCreated:*`, prefix filter `posts/`) next to the existing `users/` entry; re-apply with `awslocal s3api put-bucket-notification-configuration --bucket $S3_BUCKET_NAME --notification-configuration file://notification.json`.

## Validation — follow-ups (caching / presigned / lambda)

- [x] 1. `npm run build` (tsc) compiles with no errors (lambda is plain `.mjs`, no build). ✔ Done
- [x] 2. Caching: `GET /post` twice → second response has `X-Cache: HIT`; create/update/delete a post → next read is `MISS`; a 404 on `GET /post/:id` is **not** cached (repeat request still reaches the DB). ✔ (also verified: 422 responses are not cached, comment writes invalidate the post cache)
- [x] 3. Presigned: author gets `{ url }`; second user → 403 `notPostOwner`; bad `contentType` (e.g. `application/pdf`) → 422; `curl -X PUT --data-binary @pic.png "<url>"` succeeds against localstack. ✔ (fileName with `..` → 422 also verified)
- [x] 4. Lambda + localstack: after re-applying the notification config, `awslocal s3api put-object --bucket $S3_BUCKET_NAME --key posts/<postId>/test.png --body test.png` → the post doc's `attachments` contains `${AWS_URL}/<bucket>/posts/<postId>/test.png`; `users/<userId>/x.png` still updates `profilePicUrl`; deleting an object does **not** overwrite `profilePicUrl`. ✔ (e2e via presigned PUT + direct invokes: `posts/` → push, `users/` → profilePicUrl, `ObjectRemoved:Delete` → "Ignored event", invalid key → "Ignored key"; note: attachment is visible on `GET /post/:id` only after the 60s cache TTL or on a cache-busting query — the lambda writes to Mongo without invalidation, as documented)
- [x] 5. Attachment cap: put 11 objects under `posts/<postId>/` → the 11th is ignored (matchedCount 0). ✔ (after the off-by-one fix; 10 objects → length 10, 11th ignored)

## todo - follow-ups
- [x] if one of two users have blocked the other, neither of them can view the other's posts → covered by the detailed list below (feed filter + detail guard + user-posts guard). ✔ (vfu#1d/e, vfu#2a/b, vfu#4c/d)

## Todo — follow-up: per-user post visibility (block + privacy) (2026-12-06)

> Decisions (user-approved): the global feed also hides blocked (either direction) and private-non-friend authors — which requires **user-aware cache keys** (`withCache` keys are `${method}:${originalUrl}` today, so a filtered feed cached for one user would leak to another). Direct access returns explicit 403s (`userBlocked` / `privateProfile`, reused from the user module); the feed filters silently. `GET /user/:userId` (profile info) itself stays unguarded — the spec restricts posts, not profiles.
>
> Status update (2026-12-06): follow-up **implemented and runtime-validated** — todos 29–34 checked, `npm run build` clean, smoke `scripts/smoke-test.mjs` → **111/111** (vfu#1–4 sections are the new checks; the old post/comment suite is unchanged and still green).

- [x] 29. `src/lib/cache/withCache.ts` — `withCache(ttl, { varyByUser?: boolean })`: key becomes `${method}:${originalUrl}:${req.user?.id ?? "anon"}` when set. `delByPrefix("GET:/api/post")` still matches the suffixed keys (prefix match). ✔ (vfu#3c asserts both user-suffixed Redis keys exist; the pre-existing `fu#2f` key check was updated to the user-suffixed form)
- [x] 30. `src/app/post/repository/post.repository.ts` — `findMany(page, limit, excludeUserIds = [])` adds `userId: { $nin: excludeUserIds }` to both find + count when non-empty; new `findByAuthor(userId, page, limit)` — not-deleted filter, newest first, author populated, `{ items, total }`. ✔
- [x] 31. `src/app/post/service/post.service.ts` — inject `TOKENS.UserService`: ✔
  - `getPosts(query, requesterId)` — `userService.getInvisibleAuthorIds(requesterId)` → filtered `findMany`.
  - `getPost(postId, requesterId?)` — guard via `userService.assertCanViewAuthorPosts(requesterId, authorId)` when the requester isn't the author (internal update/delete/presigned calls pass the author's own id → self short-circuit, no extra queries). ✔ (implemented as "omit requesterId entirely" for internal calls — same effect, fewer queries)
  - `getUserPosts(targetUserId, requesterId, query)` — `assertCanViewAuthorPosts` (404 unknown / 403 blocked / 403 private / self always allowed) → `findByAuthor`.
- [x] 32. `src/app/post/dto/user-id.params.dto.ts` — `UserIdParamsSchema` (`userId` 24-hex), added to the barrel. ✔
- [x] 33. `src/app/post/controller/post.controller.ts` — `getPosts`/`getPost` pass `req.user.id`; new `getUserPosts` handler. ✔
- [x] 34. `src/app/post/route.ts` — new `GET /user/:userId` (`authGuard → withCache(60, {varyByUser: true}) → validate(params + query)`) declared **before** `GET /:id` (Express matches in order; "user" isn't 24-hex so the wrong order would 422). Existing `GET /` and `GET /:id` switch to `withCache(60, { varyByUser: true })`. ✔

## Validation — follow-up (visibility)

- [x] 1. `GET /post/user/:userId` matrix: self → 200; friend of private author → 200 + posts; stranger vs private → 403 `privateProfile`; blocked (either direction) → 403 `userBlocked`; unknown id → 404; invalid id → 422. ✔ (vfu#1a–1g)
- [x] 2. Feed filtering: private author's post hidden from strangers, visible to friends; blocked pair hidden **both** directions; own posts always visible. ✔ (vfu#2a–2e; K's feed hides ALL of A's posts while still showing an uninvolved user's — the filter is scoped to the pair)
- [x] 3. Per-user cache keys: two different users reading the same feed URL each get their own entry (first read MISS, second HIT — no cross-user leak), and writes still invalidate via the shared prefix. ✔ (vfu#3a–3d incl. direct Redis key existence checks and "cached bodies differ per user"; prefix invalidation re-proven by the older fu#2e/fu#2f checks which still pass)
- [x] 4. `GET /post/:id` of a private author's post → 403 for strangers / 200 for friends; of a blocked author's post → 403. ✔ (vfu#4a–4e)

## Todo — follow-up: logged-in user's posts endpoint (assignment requirement)

Requirement: "Get All Posts" retrieves posts created by the logged-in user. Keep the existing `GET /post` visibility-filtered feed behavior; add a dedicated endpoint so this requirement is explicit and does not change existing clients.

- [x] 35. `GET /post/me` route — require `authGuard`, apply the existing `PostQuerySchema` pagination validation and `withCache(60, { varyByUser: true })`; declare before `GET /:id` so `me` is not treated as an ObjectId.
- [x] 36. Controller — use `req.user.id` and validated pagination; return `{ message, success, data }` consistently with other post endpoints.
- [x] 37. Service — add `getMyPosts(userId, query)` which defensively caps the limit at 50 and delegates to `PostRepository.findByAuthor`; do not accept an author ID from the request.
- [x] 38. Repository — reuse existing `findByAuthor`, which filters soft-deleted posts, sorts newest first, paginates, counts results, and populates author fields. No repository changes required.
- [x] 39. Build verification — `npx tsc --noEmit` completes with no TypeScript errors.
- [x] 40. Runtime smoke test — verified `GET /post/me` returns only the authenticated user's posts, honors pagination, excludes soft-deleted posts, rejects unauthenticated requests, and uses the existing per-user cache variation. ✔ Done (2026-12-10; full `scripts/smoke-test.mjs` run: 120/120 checks pass).

## Out of scope / follow-ups

- Pagination policy update (2026-12-10): limits above 50 clamp to 50; limit=0 uses each endpoint's default; page=0 normalizes to page 1. Paginated responses include effective `page`, `limit`, and `total` fields.

- Share post, reaction module and its `reactionsCount` maintenance on Post, automated tests, refresh-token rotation/revocation store.
- Comment module now has its own plan: `docs/AIPlans/comment-plan.md` (includes `commentsCount` maintenance + post cache invalidation hooks).
- Direct attachment URL submission is not supported by the post create/update DTOs; files must use the presigned upload flow.
- Refresh-token and JWT follow-up (2026-12-10): malformed/expired refresh tokens now return 401; token signing uses seconds for JWT `expiresIn` and pins HS256; refresh verifies HS256 and requires the expected `id` and `name` claims before minting replacement tokens. The refreshed access token retains the claims needed by authenticated write routes.
- Login failure limiter follow-up (2026-12-10): counts failed credentials per email for a three-minute window, rejects at five failures, and clears the counter after successful password verification. The prior `Number(cachedAttempt) ?? 5` bug is fixed.
- [x] Auth follow-up validation: build passes; smoke tests verify refreshed `id`/`name`, a write using refreshed cookies, and malformed refresh-token rejection as 401. (2026-12-10)
