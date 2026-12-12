import Router from "express";
import { authGuard } from "../../lib/auth/auth.guard";
import { TOKENS } from "../../lib/di/tokens";
import container from "../../lib/di/container";
import { validate } from "../../lib/validation/validate";
import { NotificationController } from "./controller/notification.controller";
import { NotificationIdParamsSchema, NotificationQuerySchema } from "./dto";

export const notificationRouter = Router();
const controller = container.resolve<NotificationController>(TOKENS.NotificationController);

notificationRouter.get("/unread-count", authGuard, controller.unreadCount);
notificationRouter.patch("/read-all", authGuard, controller.markAllRead);
notificationRouter.get("/", authGuard, validate({ query: NotificationQuerySchema }), controller.list);
notificationRouter.patch("/:id/read", authGuard, validate({ params: NotificationIdParamsSchema }), controller.markRead);
