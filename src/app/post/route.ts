import Router from "express";
import { authGuard } from "../../lib/auth/auth.guard";
import { validate } from "../../lib/validation/validate";
import { withCache } from "../../lib/cache/withCache";
import container from "../../lib/di/container";
import { TOKENS } from "../../lib/di/tokens";
import { PostController } from "./controller/post.controller";
import {
  CreatePostSchema,
  PostIdParamsSchema,
  PostQuerySchema,
  PresignedAttachmentSchema,
  UpdatePostSchema,
  UserIdParamsSchema,
} from "./dto";

export const postRouter = Router();

const postController = container.resolve<PostController>(TOKENS.PostController);

postRouter.post(
  "/",
  authGuard,
  validate({ body: CreatePostSchema }),
  postController.createPost,
);

postRouter.post(
  "/:id/attachments/presigned-url",
  authGuard,
  validate({ params: PostIdParamsSchema, body: PresignedAttachmentSchema }),
  postController.generateAttachmentPresignedUrl,
);

// feeds are visibility-filtered per user (block/privacy) — cached per user
postRouter.get(
  "/",
  authGuard,
  withCache(60, { varyByUser: true }),
  validate({ query: PostQuerySchema }),
  postController.getPosts,
);

// must be declared before GET /:id — "user" isn't a 24-hex id, but Express
// matches in declaration order so the wrong order would shadow this route
postRouter.get(
  "/user/:userId",
  authGuard,
  withCache(60, { varyByUser: true }),
  validate({ params: UserIdParamsSchema, query: PostQuerySchema }),
  postController.getUserPosts,
);

// Current user's own posts; declared before GET /:id so "me" isn't parsed as
// a post id. The cache varies by authenticated user to prevent cross-user data.
postRouter.get(
  "/me",
  authGuard,
  withCache(60, { varyByUser: true }),
  validate({ query: PostQuerySchema }),
  postController.getMyPosts,
);

postRouter.get(
  "/:id",
  authGuard,
  withCache(60, { varyByUser: true }),
  validate({ params: PostIdParamsSchema }),
  postController.getPost,
);

postRouter.patch(
  "/:id",
  authGuard,
  validate({ params: PostIdParamsSchema, body: UpdatePostSchema }),
  postController.updatePost,
);

postRouter.delete(
  "/:id",
  authGuard,
  validate({ params: PostIdParamsSchema }),
  postController.deletePost,
);
