# Plan: Comment Feature (CRUD + replies)

Goal: implement the Comment flow (create / read / update / hard-delete, multi-level replies) following the same structure as the `user`, `auth` and `post` features (DI via tsyringe + `TOKENS`, repository pattern on top of `src/lib/db/abstract.repository.ts`, zod-validated DTOs, `AppError` errors, `{ message, success, data }` responses, `authGuard`), and keep `Post.commentsCount` in sync as comments/replies are added or removed.

> Prerequisites already in place (2026-12-05): `src/app/comment/` exists with bare skeletons (model, bare repository, empty service/controller/route) and `CommentController`/`CommentService`/`CommentRepository` are already registered in `src/lib/di/container.ts` + `src/lib/di/tokens.ts` — no registration changes needed, only constructor injections.
>
> Known divergence (2026-12-05): the shipped `src/lib/validation/validate.ts` only parses `req.body` and throws 400 — the post plan doc's item 3 describes a `{ body?, query?, params? }` middleware that never landed. Comment routes need params + query validation, so **Phase 0** upgrades the middleware (low complexity, ~30 lines, back-compatible) and rewires the post routes — this also fixes the post `GET /:id` / `PATCH /:id` / `DELETE /:id` / query routes, which validate their schemas against an empty body.
>
> Update (2026-12-05): Phase 0 (steps 1–2) was pulled forward and implemented together with the post follow-ups (`withCache` needed functional GET routes) — see the post plan's status update. Remaining for comments: Phases 1–4.
>
> Status update (2026-12-05 #2): implementation **complete** — Phases 1–4 todos (3–13) checked, Validation item 1 passes (`npm run build` zero errors, first try). One addition beyond the plan text: `createdAt`/`updatedAt` were made optional in `IComment` alongside `reactionsCount` — same `AbstractRepository.create` typing constraint (mongoose `timestamps: true` supplies them at runtime). Runtime smoke tests (Validation items 2–4) remain unchecked (need live MongoDB/Redis).
>
> Validation update (2026-12-05 #3): runtime validation **complete and passing** — items 2–4 checked, run via `scripts/smoke-test.mjs` against live MongoDB/Redis. All 20 comment checks pass (multi-level nesting, cascade + `commentsCount` math, 403s, 422s, cross-post parent). Prerequisite fix discovered by the run: Express 5 defines `req.query` as a getter-only accessor, so the Phase 0 middleware's write-back 500'd every comment read — fixed in `src/lib/validation/validate.ts` with `Object.defineProperty` (see the post plan's validation note).
>
> Assignment-alignment follow-up: added authenticated `GET /comment/:id` with the same block/privacy visibility safeguards as the replies route, and expanded `DELETE /comment/:id` authorization to allow either the comment author or the post author. Build/runtime validation status is tracked below.

## Decisions

1. **Hard delete + cascade** (db-design has no `isDeleted` on Comment): `DELETE /comment/:id` removes the comment **and all its descendants at any depth** (BFS-collected ids + one `deleteMany` inside the repository — the hard-delete path finally gets used); `Post.commentsCount` is decremented by the **total number of deleted rows**.
2. **Multi-level replies**: `parentId` may reference **any comment of the same post** — a top-level comment or a reply (replying to a reply is allowed, arbitrary depth, Reddit-style). `GET /comment/:id/replies` returns the **direct children** of that comment (one indexed query); the FE reconstructs the nesting from `parentId` and lazily expands deeper levels by calling the same endpoint per node. Parent must exist → 404 `commentNotExist`; parent on a different post → 400 `invalidCommentParent`. List queries stay trivial — no recursion server-side.
3. **commentsCount**: every created comment **and** reply increments `Post.commentsCount` (Facebook-style total); deletes decrement by the number of removed rows.
4. **allowComments**: creating a comment/reply on a post with `allowComments: false` → 403 `commentsNotAllowed`. Reads stay open (comments may exist from before the flag was flipped).
5. **Target post**: must exist and not be soft-deleted (checked via `PostRepository.findById`, which filters `isDeleted`) → 404 `postNotExist` reused from the post module, not duplicated.
6. **Ownership**: only the comment author may update; the comment author or the post author may delete → 403 `notCommentOwner` otherwise. Author IDs are extracted with the same populated-vs-raw-ObjectId handling as `PostService.getAuthorId`.
7. **Reads** populate author (`userName`, `profilePicUrl`). Top-level comments sorted `createdAt: desc` (newest first, consistent with posts); direct children (any depth) sorted `createdAt: asc` (thread order) — the FE assembles the tree from `parentId`.
8. **Pagination**: `?page=1&limit=10`; accept larger positive limits but cap effective results at 50 (same policy as post feeds).
9. **Content**: 1–1000 chars after trim (matches the model's existing `maxlength: 1000`); update is content-only — `postId`/`userId`/`parentId` are immutable.
10. **Cross-module DI**: `CommentService` injects both `TOKENS.CommentRepository` and `TOKENS.PostRepository` (post existence, `allowComments`, `$inc commentsCount`). Comment data access lives in `CommentRepository`; the Post counter write lives on `PostRepository` as `updateCommentsCount` (Post model writes stay in the post module).
11. **Caching interplay**: on any `commentsCount` change, invalidate post read caches via `delByPrefix("GET:/api/post")` (helper from the post plan's caching follow-up). If that follow-up hasn't landed yet, the invalidation calls are stubs to wire in when it does.
12. `reactionsCount` on Comment stays at mongoose default `0`; maintenance belongs to the future reaction module.

## Todo — Phase 0: validation middleware upgrade

- [x] 1. `src/lib/validation/validate.ts` — accept either a plain `ZodType` (back-compat: treated as `{ body: schema }` — the auth routes keep working untouched) or `{ body?, params?, query? }`; `safeParse` each part, write parsed values back to `req.body` / `req.params` / `req.query`; collect issues into `[{ path, message }]`; on failure throw `AppError("Validation failed", 422, true, issues)` (the existing `error.handler` already emits `err.details` as `errors`).
- [x] 2. `src/app/post/route.ts` — rewire to the object form: `validate({ body: CreatePostSchema })`, `validate({ query: PostQuerySchema })`, `validate({ params: PostIdParamsSchema })`, `validate({ params: PostIdParamsSchema, body: UpdatePostSchema })`. No DTO changes.

## Todo — Phase 1: model / interface / DTOs / errors

- [x] 3. `src/app/comment/interfaces/comment.interface.ts` — `reactionsCount` made optional (`reactionsCount?: number`; mongoose default supplies it at runtime and `AbstractRepository.create(data: T)` typing would otherwise require it — same fix as `IPost`); add barrel `src/app/comment/interfaces/index.ts` (folder name stays `interfaces`, not renamed to post's `interface`).
- [x] 4. `src/app/comment/model/comment.model.ts` — export `TCommentDoc = HydratedDocument<IComment>` (same as the post model); add index `{ postId: 1, parentId: 1, createdAt: 1 }` covering both list queries.
- [x] 5. `src/app/comment/dto/` — new folder, mirrored on post's:
  - `create-comment.dto.ts` — `CreateCommentSchema`: `postId` (24-hex), `content` (trim 1–1000), `parentId` (24-hex, optional).
  - `update-comment.dto.ts` — `UpdateCommentSchema`: `content` only (trim 1–1000).
  - `comment-id.params.dto.ts` — `CommentIdParamsSchema` (`id` 24-hex).
  - `post-id.params.dto.ts` — `PostIdParamsSchema` (`postId` 24-hex).
  - `comment-query.dto.ts` — `CommentQuerySchema` (`page`/`limit` coerced, defaults 1/10); services cap the effective limit at 50.
  - `index.ts` barrel with inferred type exports.
- [x] 6. `src/app/comment/errors.ts` — `commentNotExist` (404), `notCommentOwner` (403), `commentsNotAllowed` (403), `invalidCommentParent` (400). `postNotExist` imported from `../../post/errors`, not duplicated.

## Todo — Phase 2: repository

- [x] 7. `src/app/comment/repository/comment.repository.ts` — keep `@injectable()` + `super(Comment)`; add:
  - `findById(id)` — populate `userId` → `userName profilePicUrl`.
  - `findTopLevelByPost(postId, page, limit)` — filter `{ postId, parentId: null }` (matches null **and** missing), sort `createdAt: -1`, skip/limit, `countDocuments` in parallel → `{ items, total }` (author populated).
  - `findReplies(parentId, page, limit)` — **direct children** of any comment (works at every depth): filter `{ parentId }`, sort `createdAt: 1`, skip/limit, `countDocuments` → `{ items, total }` (author populated). The FE calls this per node to expand deeper levels.
  - `deleteCascade(commentId)` — collect **all descendants at any depth** with a BFS loop (repeat `find({ parentId: { $in: frontier } }).select("_id")` while the frontier is non-empty), then `deleteMany({ _id: { $in: [commentId, ...descendantIds] } })`; returns the **total deleted count** for the `$inc` delta. Typically 1–3 queries (one per nesting level involved).
- [x] 8. `src/app/post/repository/post.repository.ts` — add `updateCommentsCount(postId, delta)` → `Post.findByIdAndUpdate(postId, { $inc: { commentsCount: delta } })` (cross-module touch: keeps Post model writes inside the post repository; `AbstractRepository` untouched).

## Todo — Phase 3: service (DI)

- [x] 9. `src/app/comment/service/comment.service.ts` — constructor `@inject(TOKENS.CommentRepository)` + `@inject(TOKENS.PostRepository)`:
  - `create(createCommentDto, userId)` — `postRepository.findById(postId)` → `postNotExist`; `allowComments === false` → `commentsNotAllowed`; if `parentId`: parent via `commentRepository.findById` → `commentNotExist`; parent's post must match `dto.postId` → else `invalidCommentParent` (the parent may be a **comment or a reply** — any depth); `commentRepository.create` (DTO spread + `userId`/`postId`/`parentId` cast for ObjectId typing, as post does); `updateCommentsCount(postId, +1)`; invalidate `GET:/api/post*` cache keys (decision 11).
  - `update(commentId, userId, updateCommentDto)` — fetch → `commentNotExist` → author check (`getAuthorId`, populated/raw ObjectId) → `notCommentOwner` → repository `update({ _id: commentId }, { content })` → return re-fetched populated doc.
  - `remove(commentId, userId)` — fetch → checks → `deleteCascade` → `updateCommentsCount(postId, -deletedTotal)` (parent + all descendants) → invalidate post cache keys.
  - `getComments(postId, { page, limit })` — post must exist → `postNotExist`; `findTopLevelByPost` with defensive `Math.min(limit, 50)`.
  - `getReplies(commentId, { page, limit })` — parent must exist → `commentNotExist`; `findReplies` with `Math.min(limit, 50)`.
  - `getSingleComment(commentId, requesterId)` — fetch by ID → `commentNotExist`; enforce block visibility for the comment author and block/private visibility for its post; return the populated comment.
  - `remove(commentId, userId)` — allow the comment author or the owning post's author; otherwise `notCommentOwner`; retain descendant cascade and counter/cache maintenance.

## Todo — Phase 4: controller / routes / wiring

- [x] 10. `src/app/comment/controller/comment.controller.ts` — `@inject(TOKENS.CommentService)`; arrow handlers with try/catch → `next(error)`; `req.params.id as string` / `req.query as CommentQueryDto` (already coerced by middleware); responses `{ message, success, data }` (201 on create, 200 elsewhere; delete returns 200 without data).
- [x] 11. `src/app/comment/route.ts` — named `commentRouter`, controller resolved from the container, everything behind `authGuard`:
  - `POST /` — `validate({ body: CreateCommentSchema })` → `createComment`.
  - `GET /post/:postId` — `validate({ params: PostIdParamsSchema, query: CommentQuerySchema })` → `getComments`.
  - `GET /:id/replies` — `validate({ params: CommentIdParamsSchema, query: CommentQuerySchema })` → `getReplies`.
  - `GET /:id` — `validate({ params: CommentIdParamsSchema })` → `getComment`; declare alongside the replies route so it does not shadow `/:id/replies`.
  - `PATCH /:id` — `validate({ params: CommentIdParamsSchema, body: UpdateCommentSchema })` → `updateComment`.
  - `DELETE /:id` — `validate({ params: CommentIdParamsSchema })` → `deleteComment`.
- [x] 12. `src/route.ts` — `router.use('/comment', commentRouter)` (replaces the commented `// app.use('/comment',commentRouter);` line; `// app.use('/reaction',reactionRouter);` stays for the reaction module).
- [x] 13. DI — verified: `CommentController`/`CommentService`/`CommentRepository` already registered in `src/lib/di/container.ts`; no changes needed.

## Validation

- [x] 1. `npm run build` (tsc) compiles with no errors. ✔ Done (first try)
- [x] 2. `npm run dev` smoke test — needs live MongoDB/Redis: ✔ Done (2026-12-05, `scripts/smoke-test.mjs`)
  - [x] Login → create post → `POST /comment` → shows in `GET /comment/post/:postId` (newest first, author populated). ✔
  - [x] Reply (`parentId` set) → visible in `GET /comment/:id/replies` (oldest first). ✔
  - [x] Reply to a reply (3-level chain: comment → reply → reply-of-reply) → 201; visible via `GET /comment/:replyId/replies` (multi-level nesting works). ✔
  - [x] `PATCH /comment/:id` on own comment → 200; second user → 403 `notCommentOwner`. ✔
  - [x] `DELETE /comment/:id` with nested descendants → the whole subtree gone (any depth); `Post.commentsCount` drops by the total deleted. ✔ (4 → 1 after deleting a 3-row subtree)
  - [x] Post created with `allowComments: false` → `POST /comment` → 403 `commentsNotAllowed`. ✔
  - [x] Comment on a soft-deleted post → 404 `postNotExist`. ✔
  - [x] Extra (decision 2): parent from another post → 400 `invalidCommentParent`; parent deleted by an earlier cascade → 404 `commentNotExist`. ✔
- [x] 3. Pagination + params: `?page=1&limit=10` works; page=0 normalizes to 1, limit=0 uses the default, limits over 50 succeed but return at most 50; responses include page, limit, and total; invalid `:id`/`:postId` (e.g. `abc`) → 422 with `errors` array, no DB writes.
- [x] 4. Post/auth regression after Phase 0: post routes (create/list/get/update/delete) and auth routes (register/login) still behave with the upgraded `validate` (auth keeps the plain-schema form). ✔ (register/login/post full flows re-run clean; the Express 5 `req.query` getter fix was needed first)

## todo - follow-ups
- [x] if one of two users have blocked the other, neither of them can comment or reply on the other's posts → covered by the detailed list below. ✔ (cfu#1a)
- [x] if one of two users have blocked the other, neither of them can see or reply on the other's comments or replies in other posts → covered by the detailed list below. ✔ (cfu#1b, cfu#3a–c)

## Todo — follow-up: block-aware comments (2026-12-06)

> Guards reuse `UserService` (DI) — no new module. Rule set: you can't comment on a post whose author you can't see (blocked **or** private-and-not-friend — same guard as post visibility); you can't reply to a blocked user's comment; comment/reply listings filter out rows authored by blocked-either users relative to the **requester**; a private post's comment thread is only readable by the author's friends. Author-only update/delete paths are unchanged.
>
> Status update (2026-12-06): follow-up **implemented and runtime-validated** — todos 14–16 checked, `npm run build` clean, smoke `scripts/smoke-test.mjs` → **111/111** (cfu#1–3 sections are the new checks; the whole pre-existing comment suite is unchanged and still green).

- [x] 14. `src/app/comment/service/comment.service.ts` — inject `TOKENS.UserService`: ✔ (post-author guard uses the shared `assertCanViewAuthorPosts` — covers both block and privacy in one check; a `getPostAuthorId` helper mirrors `PostService`'s populated-doc pattern)
  - `create`: after post + `allowComments` checks — commenter ≠ post author → `assertCanViewAuthorPosts(commenter, postAuthor)` (403 blocked/private — "can't comment on the other's posts"); when `parentId` is set and its author ≠ commenter → `isBlockedEitherDirection(commenter, parentAuthor)` → 403 `userBlocked` ("can't reply on the other's comments").
  - `getComments(postId, requesterId, query)`: post author ≠ requester → `assertCanViewAuthorPosts` (private post's thread is friends-only); list filtered with `getBlockedEitherDirectionIds(requester)`.
  - `getReplies(commentId, requesterId, query)`: parent author blocked-either vs requester → 403; the parent's post gets the same privacy guard; replies filtered the same way.
- [x] 15. `src/app/comment/repository/comment.repository.ts` — `findTopLevelByPost` / `findReplies` gain optional `excludeUserIds: string[] = []` → `userId: { $nin: excludeUserIds }` on both find + count when non-empty. ✔
- [x] 16. `src/app/comment/controller/comment.controller.ts` — `getComments`/`getReplies` pass `req.user.id`. ✔

## Validation — follow-up (block-aware comments)

- [x] 1. Comment on a blocked author's post → 403 (both directions of the block); reply to a blocked user's comment on a third user's post → 403. ✔ (cfu#1a, cfu#1b)
- [x] 2. Comment on a private author's post: stranger → 403, friend → 201. ✔ (cfu#2a; the friend→201 case is the `pcFriend` setup check, and the author→201 self case is `pcSelf`)
- [x] 3. Comment lists exclude blocked users' comments relative to the requester (same thread read by each side shows the other's comments missing); replies listing under a blocked author's comment → 403; a private post's `GET /comment/post/:postId` → 403 for strangers / 200 for friends. ✔ (cfu#3a–3f — also 403 on the blocked author's own thread)

## Todo — follow-up: assignment comment endpoints/authorization

- [x] 17. `GET /comment/:id` — authenticated route with `CommentIdParamsSchema`, controller response in the standard envelope, and service-level block/private visibility checks matching the replies endpoint.
- [x] 18. `DELETE /comment/:id` — allow the comment author or the post author; preserve cascade deletion, `commentsCount` decrement, and post-cache invalidation. Other users continue to receive `notCommentOwner`.
- [x] 19. Verification — build and runtime smoke tests passed for fetching an existing/missing comment, block/privacy access rules, deletion by comment author, deletion by post author, rejection of an unrelated user, and cascade/counter behavior. ✔ Done (2026-12-10; full `scripts/smoke-test.mjs` run: 120/120 checks pass; `tsc --noEmit` clean).

## Out of scope / follow-ups

- Reactions on comments and `reactionsCount` maintenance (reaction module).
- Fetching a whole subtree in one request (server-side traversal / `rootId` denormalization) — the API serves direct children and the FE expands lazily.
- Caching of comment reads (only post cache invalidation is handled here).
- Notifications to the post/comment author, edit history/edit window, rate limiting.
- The cache invalidation calls depend on `delByPrefix` from the post plan's caching follow-up — if that lands later, wire them then.
