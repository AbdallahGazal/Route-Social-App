# Plan: Notification Feature (in-app + Firebase push)

## Goal

Add a notification feature using the existing feature layout, tsyringe dependency injection, repository pattern, Zod validation, `AppError` conventions, and response envelope. Persist notifications in MongoDB and deliver best-effort Firebase Cloud Messaging (FCM) pushes using the Firebase provider already initialized by `src/lib/notification/init.ts` and registered in `src/lib/di/container.ts`.

## Implementation status (2026-12-10)

Core feature, REST API, enum-backed model, DI wiring, FCM data/multicast support, and friend-request/post/comment/reply/reaction event hooks have been implemented. `npm run build` passes. The broad `scripts/smoke-test.mjs` covers inbox isolation, mark-one-read, comment/reaction event delivery, reaction idempotency/counting, and comment-cascade cleanup. It currently reports 131 passed and 1 failed: the pre-existing local `src/app/post/dto/post-query.dto.ts` edit omits the 50-item maximum expected by the legacy test. That file was not changed as part of this implementation.

## Current-state findings

- `src/lib/notification/init.ts` constructs `firebaseProvider`; the DI container imports and registers that instance under `TOKENS.FirebaseProvider`. Reuse it; do not call `initializeApp` from the feature or create a second Firebase app.
- `FirebaseProvider.send(to, title, body)` currently sends to one token and does not provide an FCM data payload. The current login flow in `AuthService` uses it, so any provider change must retain backward compatibility.
- Users store FCM tokens in `IUser.FCMTokens`.
- The user feature owns friend requests, friend-list rows, and block-list rows. Friendship is represented bidirectionally in `FriendList`.
- Posts and comments each have their own services/repositories and `reactionsCount` fields. Comments support replies through `parentId`.
- There is no notification collection, feature route, or notification-service integration yet.

## Decisions

1. **Module layout** — add `src/app/notification/` with `controller/`, `dto/`, `enum/`, `interface/`, `model/`, `repository/`, `service/`, `errors.ts`, and `route.ts`, following neighboring features. Mount at `/api/notification`.
2. **Enum types** — define TypeScript enums in `src/app/notification/enum/notification-type.enum.ts` and `notification-target-type.enum.ts`; export them through `enum/index.ts`. Use these enums in the interface, Mongoose enum validators, service signatures, and Zod request schemas. Do not duplicate free-form string unions or magic strings.
3. **Proposed notification enum values**:

   ```ts
   export enum NotificationTypeEnum {
     FRIEND_REQUEST_RECEIVED = "friend_request_received",
     FRIEND_REQUEST_ACCEPTED = "friend_request_accepted",
     FRIEND_POST_CREATED = "friend_post_created",
     POST_COMMENTED = "post_commented",
     COMMENT_REPLIED = "comment_replied",
     POST_REACTED = "post_reacted",
     COMMENT_REACTED = "comment_reacted",
   }

   export enum NotificationTargetTypeEnum {
     FRIEND_REQUEST = "friendRequest",
     USER = "user",
     POST = "post",
     COMMENT = "comment",
   }
   ```

   Reaction-related notification enum values are reserved for the reaction integration phase; do not emit them until reactions are implemented.
4. **Schema fields** — use camelCase in TypeScript/Mongoose, consistent with the codebase; map the DB-design names `sender_id`, `recipient_id`, `target_id`, `is_read`, and `created_at` to `senderId`, `recipientId`, `targetId`, `isRead`, and Mongoose `createdAt` rather than mixing naming conventions.
   - `_id`: MongoDB notification identifier (`notification_id` in the design).
   - `senderId`: required `ObjectId`, ref `User`.
   - `recipientId`: required `ObjectId`, ref `User`.
   - `type`: required `NotificationTypeEnum`, validated with `enum: Object.values(NotificationTypeEnum)`.
   - `targetId`: required `ObjectId`.
   - `targetType`: required `NotificationTargetTypeEnum`; include this addition because `target_id` alone cannot distinguish a request, user, post, or comment.
   - `isRead`: Boolean, default `false`.
   - `createdAt`: supplied by Mongoose timestamps; no need to store a parallel `created_at` field.
   - Optional `readAt` can be added if the UI needs the time a notification was read; otherwise omit it for the first version.
5. **Indexes** — index `{ recipientId: 1, createdAt: -1 }` for inbox pagination and `{ recipientId: 1, isRead: 1, createdAt: -1 }` for unread filtering/counts. Consider a uniqueness/deduplication key only if a concrete retry policy requires it; do not prevent repeated legitimate actions from notifying.
6. **Persistence and push** — persist the in-app notification first. Send FCM as a best-effort side effect; a push failure is logged and must not undo the originating post/comment/friend-request operation or the persisted notification. Do not silently drop the persisted notification merely because a recipient has no FCM tokens.
7. **FCM data** — plan a backward-compatible provider extension accepting optional string-valued `data` (e.g. `notificationId`, `type`, `targetId`, `targetType`). Retain the existing `send(to, title, body)` usage for login. Add a multi-token method or equivalent batching method for a user's `FCMTokens`; deduplicate tokens and handle per-token failures without failing the business action. Keep sensitive post/comment content out of push payloads and use generic titles/bodies.
8. **DI and avoiding cycles** — add `NotificationController`, `NotificationService`, and `NotificationRepository` tokens and register them in `src/lib/di/tokens.ts` and `container.ts`. Register controller/service/repository singletons using the existing conventions. `NotificationService` should inject its repository, `UserRepository` (recipient token lookup), `FriendListRepository` and `BlockListRepository` (post-friend recipient selection/filtering), plus the existing `FirebaseProvider`. Do not inject `UserService` into `NotificationService` if `UserService` is also wired to `NotificationService`; avoid a dependency cycle. If visibility helpers are needed, extract a cycle-free collaborator or keep event eligibility enforced by the originating feature service.
9. **Recipient authorization** — inbox/list/read state is always scoped by `req.user.id`; clients never choose a `recipientId`. A user may only mark their own notification(s) read. Notification reads should not use the generic response cache initially.

## Notification event matrix

| Event | Recipient(s) | Target type / ID | Suppression and eligibility |
|---|---|---|---|
| Friend request created | Request receiver | `FRIEND_REQUEST` / new request `_id` | Notify only after the request is successfully stored. Do not notify on duplicate/rejected requests. |
| Friend request accepted | Original request sender | `USER` / accepting user's ID (or request ID if the client needs it; choose one contract and document it) | Cover explicit accept and the reciprocal-request auto-accept path. Do not notify on decline/cancel. |
| Friend publishes a post | Each current friend of the author | `POST` / new post `_id` | Exclude author; deduplicate recipient IDs; respect current friend relationships and block state; only after post creation succeeds. |
| Comment on a post | Post author | `POST` / post `_id` | Suppress self-notification. Do not notify if comment creation fails or the post cannot be commented on. |
| Reply to a comment | Post author and direct parent-comment author | `COMMENT` / parent comment `_id` for the reply notification (while preserving access to post context as needed) | Exclude actor; deduplicate when the two recipients are the same; suppress self-notifications. No notification to every ancestor in the thread. |
| Reaction to a post/comment | Target author | `POST` or `COMMENT` / target ID | Deferred until reaction plan is implemented. Notify only when a new reaction is created; suppress self-reactions and do not send on type changes/removal. |

For friend-post fan-out, fetch the author's friend IDs through `FriendListRepository`; exclude the author and any recipient with a block relationship in either direction. A private profile's posts are visible to friends by current application rules, so only existing friends are candidates. Avoid sending to deleted/unavailable users and users without FCM tokens; the latter still receive an in-app notification.

For comment/reply notifications, rely on `CommentService`'s existing target-post visibility and parent/block validation. Determine recipient IDs from the post author and, for replies, the direct parent's author. Deduplicate before persistence and never notify the acting user.

## Planned API

All routes require `authGuard` and use the standard `{ message, success, data }` response shape:

- `GET /api/notification?page=1&limit=20&unreadOnly=true|false` — current user's paginated inbox, newest first; cap `limit` at 50; return `{ items, total, page, limit }`.
- `GET /api/notification/unread-count` — unread count for the authenticated user.
- `PATCH /api/notification/:id/read` — mark one of the authenticated user's notifications read; define whether an already-read notification is an idempotent success (recommended).
- `PATCH /api/notification/read-all` — mark all unread notifications for the authenticated user read; return the modified count.

Validate ObjectIds, query values, and pagination with feature-local Zod DTO schemas. Ensure `/:id/read` is declared after the fixed `/read-all` path (or otherwise order routes so static paths cannot be consumed as IDs).

## Todo — Phase 1: types / model / repository

- [x] 1. Add `NotificationTypeEnum` and `NotificationTargetTypeEnum` in `src/app/notification/enum/`; export via `enum/index.ts`.
- [x] 2. Add `INotification` interface that imports the enums and uses Mongoose `Types.ObjectId` for sender, recipient, and target references.
- [x] 3. Add `Notification` Mongoose model with enum validation, `isRead: false`, timestamps, and the planned inbox/unread indexes; export `TNotificationDoc`.
- [x] 4. Add injectable `NotificationRepository` over `AbstractRepository`; implement recipient-scoped pagination, unread count, mark-one-read, and mark-all-read with atomic filters/updates.

## Todo — Phase 2: DI / service / delivery

- [x] 5. Add notification controller/service/repository tokens and register singletons in the DI container. Reuse the preinitialized `TOKENS.FirebaseProvider` instance; do not create another Firebase app.
- [x] 6. Implement `NotificationService` to persist one or more recipient notifications, construct FCM title/body/data from the enum type and target, look up recipient `FCMTokens`, and send best-effort pushes. Normalize/deduplicate recipients and suppress sender-as-recipient.
- [x] 7. Extend `FirebaseProvider` with optional data payload and multi-token delivery while preserving the existing single-token login call. Catch/log provider errors at the notification side-effect boundary, not by swallowing repository errors.
- [x] 8. Define the FCM string-data contract and notification display copy per enum. Keep payloads free of private content and ensure the client can deep-link using `targetType` + `targetId`.

## Todo — Phase 3: API

- [x] 9. Add list/query/ID DTOs using the enum types where applicable; list only the authenticated user's notifications.
- [x] 10. Add notification errors for missing/unauthorized notification access, controller handlers, and authenticated routes.
- [x] 11. Mount `notificationRouter` at `/api/notification`; order fixed routes safely relative to ID routes.
- [ ] 12. Runtime-verify list pagination, unread filter/count, read-one, read-all, idempotency, and attempts to access or mutate another user's notification. Current smoke coverage verifies recipient isolation, cross-user read denial, and mark-one-read; pagination/read-all still need explicit smoke assertions.

## Todo — Phase 4: event integrations

- [x] 13. `UserService.createFriendRequest`: after successful persistence, create/send `FRIEND_REQUEST_RECEIVED` to the receiver. Ensure this is only done in the newly-created-request branch.
- [x] 14. `UserService.acceptFriendRequest` and reciprocal-request auto-accept branch in `createFriendRequest`: create/send `FRIEND_REQUEST_ACCEPTED` to the original sender. Avoid sending it before friendship persistence succeeds.
- [x] 15. `PostService.create`: after the post is persisted, select current friends, filter author/blocks/deleted users, then dispatch `FRIEND_POST_CREATED` to unique recipients. Delivery/persistence failures must not roll back the created post; record/log failures for observability.
- [x] 16. `CommentService.create`: after comment and counter updates succeed, notify the post author with `POST_COMMENTED` for a top-level comment; for a reply, notify eligible post author and direct parent author using `COMMENT_REPLIED`. Deduplicate and exclude actor.
- [ ] 17. Keep cancellation/decline, post update/delete, comment update/delete, and notification-generated events out of scope unless explicitly requested.

## Validation plan

- [x] 18. Build/typecheck and confirm Firebase is initialized only through the existing `init.ts` export/DI registration. `npm run build` passes.
- [ ] 19. Test each event's saved notification fields, target enum/ID, sender, and recipient; ensure self-action produces no notification. Current smoke verifies event types/targets for comments, reactions, friend request, and friend post, but not every field/event.
- [ ] 20. Test friend-post recipient fan-out for one/multiple friends, deduplication, stale friendships, author exclusion, both block directions, private profile behavior, and no friend tokens.
- [ ] 21. Test top-level comments and replies for post-author/parent-author routing, same-person deduplication, self-notification suppression, blocked cases, and failed comment creation.
- [ ] 22. Mock/force FCM failure and verify the underlying action plus in-app record remain successful; test multiple tokens and partial token failures.
- [ ] 23. Test endpoint auth, pagination cap, unread-only filter/count, mark-one/read-all, unknown IDs, and cross-user isolation.
- [ ] 24. After reaction implementation, cover reaction notification creation/type-change/removal cases in the reaction plan's final integration checks.

## Out of scope

- Socket.IO live notification delivery, GraphQL notification API, email notifications, scheduled digests, notification retention/TTL, user notification preferences, and share/message events.
- Reaction event emission until the reaction feature exists.
