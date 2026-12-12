import { AppError } from "../../lib/error/error";

export const notificationNotFound = new AppError("Notification not found", 404);
