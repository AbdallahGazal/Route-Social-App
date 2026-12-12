import { NextFunction, Request, Response } from "express";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { NotificationQueryDto } from "../dto";
import { NotificationService } from "../service/notification.service";

@injectable()
export class NotificationController {
  constructor(
    @inject(TOKENS.NotificationService)
    private readonly notificationService: NotificationService,
  ) {}

  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, limit, unreadOnly } = req.query as unknown as NotificationQueryDto;
      const data = await this.notificationService.list(req.user?.id as string, page, limit, unreadOnly);
      res.status(200).json({ message: "Notifications fetched successfully", success: true, data });
    } catch (error) { next(error); }
  };

  unreadCount = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const count = await this.notificationService.unreadCount(req.user?.id as string);
      res.status(200).json({ message: "Unread notifications counted successfully", success: true, data: { count } });
    } catch (error) { next(error); }
  };

  markRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.notificationService.markRead(req.user?.id as string, req.params.id as string);
      res.status(200).json({ message: "Notification marked as read", success: true });
    } catch (error) { next(error); }
  };

  markAllRead = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const modifiedCount = await this.notificationService.markAllRead(req.user?.id as string);
      res.status(200).json({ message: "Notifications marked as read", success: true, data: { modifiedCount } });
    } catch (error) { next(error); }
  };
}
