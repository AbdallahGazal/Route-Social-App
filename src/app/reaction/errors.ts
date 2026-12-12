import { AppError } from "../../lib/error/error";

export const reactionTargetNotFound = new AppError("Reaction target not found", 404);
