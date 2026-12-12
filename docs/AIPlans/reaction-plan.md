# Plan: Reaction Feature (Post + Comment)

## Goal

Implement reactions on posts and comments using the existing feature conventions: tsyringe DI, repository pattern, Zod DTO validation, `AppError` handling, authenticated routes, and response envelopes. Persist one reaction per user per target, keep the target's `reactionsCount` accurate, and integrate newly-created reactions with the notification feature after that feature is available.

## Implementation status (2026-12-10)

Core enum-backed reaction persistence, API, DI, visibility checks, counters, comment-cascade cleanup, and notification integration have been implemented. All reaction-specific enums, interface, model, repository, DTOs, errors, service, controller, and routes live under `src/app/reaction/`; Post and Comment retain only target-specific data and counter methods. `npm run build` passes. The broad `scripts/smoke-test.mjs` covers create/repeat/change/remove, aggregate counts, comment reactions, reaction notification, and cascade cleanup. It reports 131 passed and 1 failed: a pre-existing local edit to `src/app/post/dto/post-query.dto.ts` omits the 50-item maximum expected by the legacy test. The reaction row mutation and target counter update are separate writes (not transactional), so process failure between those writes can temporarily desynchronize counts; this is a known limitation for follow-up hardening.

## Current-state findings

- `Post` and `Comment` models already have `reactionsCount` defaults, but no reaction collection or API exists.
- The DB design specifies `userId`, polymorphic `refId` (`postId` or `commentId`), `onModel` (`Post` or `Comment`), reaction type (`Like`, `Love`, `Care`, `Angry`), and timestamps.
- `src/route.ts` has a commented placeholder for `/reaction`.
- Post and comment services already enforce visibility/block/privacy rules for reads and writes; the reaction feature should reuse these rules rather than permit reacting to hidden targets.
- `CommentRepository.deleteCascade` hard-deletes a comment and every descendant, so reaction cleanup must be included in that deletion flow or an explicitly designed equivalent.
- Notification integration is planned in `docs/AIPlans/notification-plan.md` and should not be wired until that feature exists.

## Decisions

1. **Feature layout** — keep all reaction-specific code under `src/app/reaction/`:

   ```text
     src/app/reaction/
      enum/reaction-type.enum.ts
      enum/reaction-target-model.enum.ts
      interface/reaction.interface.ts
      model/reaction.model.ts
      repository/reaction.repository.ts
   ```

    Export from small barrels where useful. The reaction model/repository persist both Post and Comment targets. Post and Comment retain their target-specific fields and counter methods only.
2. **Feature/API ownership** — `src/app/reaction/` owns the reaction DTOs, errors, enums, interface, model, repository, service, controller, and routes.
3. **Use TypeScript enums throughout** — define and export enums; import them into `IReaction`, the Mongoose schema, service/controller types, and Zod schemas. No raw string unions or unvalidated string constants.
4. **Proposed enums**:

   ```ts
   export enum ReactionTypeEnum {
     LIKE = "Like",
     LOVE = "Love",
     CARE = "Care",
     ANGRY = "Angry",
   }

   export enum ReactionTargetModelEnum {
     POST = "Post",
     COMMENT = "Comment",
   }
   ```

   Use `ReactionTargetModelEnum.POST` and `.COMMENT` as the stored Mongoose `onModel` values and as the allowlist for route target types. In Zod, validate against the enum (e.g. `z.nativeEnum(ReactionTypeEnum)` if supported by the installed Zod API, otherwise an explicit `z.enum` built from the enum values). Verify the actual installed API before implementation.
5. **Reaction schema** — `userId: ObjectId ref User`, `refId: ObjectId`, `onModel: ReactionTargetModelEnum`, `type: ReactionTypeEnum`, timestamps. Model name can be `Reaction`. Keep the DB-design field name `onModel` for compatibility with the stated schema.
6. **Uniqueness** — unique compound index `{ userId: 1, refId: 1, onModel: 1 }`; a user has exactly zero or one reaction on a given target. Add target lookup index `{ onModel: 1, refId: 1 }`, optionally including `type` if query profiling warrants it. Handle duplicate-key races as an idempotent upsert/replace, not an unexplained 500.
7. **Set/change/remove semantics** — use an idempotent set operation: create if absent, change `type` if present, no-op if same type. A set/change operation should return whether the reaction was newly created, changed, or unchanged so counter and notification effects are correct. Removal is idempotent and only decrements if a row was actually deleted.
8. **Counter semantics** — Post and Comment `reactionsCount` count total active reaction rows, irrespective of type. New reaction → `+1`; type change → `0` delta; removed existing reaction → `-1`; repeated set/remove → `0` delta. Perform the reaction row mutation and count update transactionally where the MongoDB deployment supports transactions; otherwise use atomic updates and a reconciliation strategy, and document the limitation.
9. **Target validation/visibility** — Post targets must exist and not be soft-deleted; Comment targets and their parent post must exist. The requester must be allowed to view the post/comment under existing private-profile and block rules. Do not allow reactions to comments on a post the requester cannot view. Keep target author/ID extraction robust to populated documents versus raw ObjectIds.
10. **Deletion cleanup** — when comment cascade deletes a subtree, delete all reactions whose `onModel` is `COMMENT` and `refId` is any removed comment ID. Avoid counter updates on rows that are being removed. For soft-deleted posts, retain reaction rows initially but make read/write endpoints reject the deleted target. A later retention policy may clean them up.
11. **Notification integration** — after notification feature is implemented, a newly-created reaction may send `POST_REACTED` or `COMMENT_REACTED` to the target author. Never notify on own reactions, type changes, repeated idempotent requests, or removals. Notification failures must not reverse a successful reaction.

## Planned API

All endpoints require `authGuard`; `targetType` is validated against `ReactionTargetModelEnum` and `targetId` is a 24-hex Mongo ID:

- `PUT /api/reaction/:targetType/:targetId` with `{ "type": "Like" }` — create/change reaction; idempotent for same type.
- `DELETE /api/reaction/:targetType/:targetId` — remove the authenticated user's reaction; repeated removal is a no-op success.
- `GET /api/reaction/:targetType/:targetId` — return counts by enum value and the current user's reaction (or `null`). Require target visibility. Avoid exposing individual reactor identities in the initial API.

Example summary shape:

```json
{
  "total": 12,
  "counts": { "Like": 8, "Love": 3, "Care": 1, "Angry": 0 },
  "myReaction": "Love"
}
```

Do not accept `userId`, `refId`, or `onModel` from the body; derive the actor from auth and target from validated route parameters.

## Todo — Phase 1: enums / interface / model

- [x] 1. Add `ReactionTypeEnum` and `ReactionTargetModelEnum` under `src/app/reaction/enum/`, with an enum barrel; use stable serialized values exactly as specified in the DB design.
- [x] 2. Add `IReaction` under `src/app/reaction/interface/reaction.interface.ts`, importing the enums and typing user/target IDs as `Types.ObjectId`.
- [x] 3. Add `Reaction` model under `src/app/reaction/model/reaction.model.ts`, schema enum validators, timestamps, `TReactionDoc`, unique user-target index, and target lookup index.
- [x] 4. Keep reaction-specific enums/interfaces in the reaction feature and avoid changing existing Post/Comment `reactionsCount` defaults.

## Todo — Phase 2: shared repository / DI

- [x] 5. Add injectable `ReactionRepository` under `src/app/reaction/repository/` based on `AbstractRepository<IReaction>`; implement get-by-user-and-target, atomic upsert/set, delete returning whether a row existed, target count aggregation by enum, and delete-by-target(s) for comment cascade cleanup.
- [x] 6. Add reaction controller/service/repository DI tokens in `src/lib/di/tokens.ts`; register the repository, service, and controller in `src/lib/di/container.ts` under a clearly named `ReactionRepository` token.
- [x] 7. Inject `ReactionRepository` into the reaction service and comment cascade cleanup without cyclic feature-service dependencies.
- [x] 8. Add target counter update methods in `PostRepository` and `CommentRepository` using atomic `$inc`. Writes remain within their respective repositories.

## Todo — Phase 3: reaction feature API/service

- [x] 9. Add `src/app/reaction/dto/` schemas for target params and set body. Validate `targetType` against `ReactionTargetModelEnum`, IDs as 24-hex, and body type as `ReactionTypeEnum`.
- [x] 10. Add reaction-specific `AppError` definitions for missing target and invalid/hidden target as appropriate; reuse existing post/comment visibility errors where status/message semantics are correct.
- [x] 11. Implement service `setReaction`, `removeReaction`, and `getReactionSummary`. Derive `userId` from the controller/auth context; validate target and visibility before mutation/read; handle races; apply counter deltas only when the persisted reaction count changes.
- [x] 12. For `COMMENT` target visibility, load the comment and its post, then apply block/privacy constraints matching the comment read path. Resolve target author from persisted target data.
- [x] 13. Add controller and authenticated route handlers under `src/app/reaction/route.ts`; mount at `/api/reaction` in `src/route.ts`.

## Todo — Phase 4: deletion cleanup and notifications

- [x] 14. Update comment cascade deletion to identify every deleted comment ID and delete corresponding `COMMENT` reactions; ensure no orphan rows remain when deleting top-level comments or nested replies.
- [ ] 15. Decide whether cascade deletion and reaction cleanup are wrapped in a Mongo transaction; if transactions are unavailable, document failure recovery and add an orphan-reconciliation test/utility rather than claiming atomicity.
- [x] 16. After notification feature integration, use `NotificationService` for newly-created post/comment reactions. Notify target author only; suppress self-actions and non-create mutations; treat notification delivery as best effort.

## Validation plan

- [x] 17. Build/typecheck; enum validation is used in model/DTO; `npm run build` passes.
- [x] 18. Test create, same-type repeat, change type, remove, repeat remove; verify each counter delta is respectively `+1`, `0`, `0`, `-1`, `0`.
- [ ] 19. Test unique-index race with concurrent requests from the same user to the same target; verify one row and a correct counter.
- [x] 20. Test aggregation counts including zero-count enum values and `myReaction` for an actor with/without a reaction.
- [ ] 21. Test missing/deleted Post, missing Comment, comment whose post is deleted, blocked/private visibility, and author self-reactions.
- [x] 22. Test comment cascade cleanup removes reactions for the parent and all descendant comments without corrupting remaining post/comment counters.
- [x] 23. After notification integration, test only a newly-created non-self reaction generates one in-app notification; type changes, repeated set, and removal do not create duplicates. FCM failure injection still needs a dedicated test.

## Out of scope

- Per-user reaction histories/reactor lists, reaction pagination, reaction analytics beyond counts, reaction notifications before NotificationService exists, and GraphQL/Socket.IO reaction subscriptions.
