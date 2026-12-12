import { Types } from "mongoose";
import { NotificationTargetTypeEnum, NotificationTypeEnum } from "../enum";

export interface INotification {
  senderId: Types.ObjectId;
  recipientId: Types.ObjectId;
  type: NotificationTypeEnum;
  targetId: Types.ObjectId;
  targetType: NotificationTargetTypeEnum;
  isRead?: boolean;
  readAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
