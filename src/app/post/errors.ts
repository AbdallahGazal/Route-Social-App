import { AppError } from "../../lib/error/error";

export const postNotExist = new AppError("Post not found", 404);
export const notPostOwner = new AppError("You are not allowed to modify this post", 403);
