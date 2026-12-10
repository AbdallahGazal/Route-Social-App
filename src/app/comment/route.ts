import Router from "express";
import { authGuard } from "../../lib/auth/auth.guard";
import { validate } from "../../lib/validation/validate";
import container from "../../lib/di/container";
import { TOKENS } from "../../lib/di/tokens";
import { CommentController } from "./controller/comment.controller";
import {
  CommentIdParamsSchema,
  CommentQuerySchema,
  CreateCommentSchema,
  PostIdParamsSchema,
  UpdateCommentSchema,
} from "./dto";

export const commentRouter = Router();

const commentController = container.resolve<CommentController>(
  TOKENS.CommentController,
);

commentRouter.post(
  "/",
  authGuard,
  validate({ body: CreateCommentSchema }),
  commentController.createComment,
);

commentRouter.get(
  "/post/:postId",
  authGuard,
  validate({ params: PostIdParamsSchema, query: CommentQuerySchema }),
  commentController.getComments,
);

commentRouter.get(
  "/:id/replies",
  authGuard,
  validate({ params: CommentIdParamsSchema, query: CommentQuerySchema }),
  commentController.getReplies,
);

commentRouter.get(
  "/:id",
  authGuard,
  validate({ params: CommentIdParamsSchema }),
  commentController.getComment,
);

commentRouter.patch(
  "/:id",
  authGuard,
  validate({ params: CommentIdParamsSchema, body: UpdateCommentSchema }),
  commentController.updateComment,
);

commentRouter.delete(
  "/:id",
  authGuard,
  validate({ params: CommentIdParamsSchema }),
  commentController.deleteComment,
);
