import { AppError } from "../../lib/error/error";

// reused from the post module instead of duplicated
export { postNotExist } from "../post/errors";

export const commentNotExist = new AppError("Comment not found", 404);
export const notCommentOwner = new AppError(
  "You are not allowed to modify this comment",
  403,
);
export const commentsNotAllowed = new AppError(
  "Comments are disabled for this post",
  403,
);
export const invalidCommentParent = new AppError(
  "Parent comment must belong to the same post",
  400,
);
