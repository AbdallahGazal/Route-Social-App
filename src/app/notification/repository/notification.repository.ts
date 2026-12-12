import { injectable } from "tsyringe";
import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { INotification } from "../interface";
import { Notification, TNotificationDoc } from "../model/notification.model";

@injectable()
export class NotificationRepository extends AbstractRepository<INotification> {
  constructor() {
    super(Notification);
  }

  async listForRecipient(
    recipientId: string,
    page: number,
    limit: number,
    unreadOnly: boolean,
  ): Promise<{ items: TNotificationDoc[]; total: number; page: number; limit: number }> {
    const filter = { recipientId, ...(unreadOnly ? { isRead: false } : {}) };
    const [items, total] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("senderId", "userName profilePicUrl"),
      Notification.countDocuments(filter),
    ]);
    return { items, total, page, limit };
  }

  unreadCount(recipientId: string): Promise<number> {
    return Notification.countDocuments({ recipientId, isRead: false });
  }

  async markRead(recipientId: string, id: string): Promise<TNotificationDoc | null> {
    return Notification.findOneAndUpdate(
      { _id: id, recipientId },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true },
    );
  }

  async markAllRead(recipientId: string): Promise<number> {
    const result = await Notification.updateMany(
      { recipientId, isRead: false },
      { $set: { isRead: true, readAt: new Date() } },
    );
    return result.modifiedCount;
  }
}
