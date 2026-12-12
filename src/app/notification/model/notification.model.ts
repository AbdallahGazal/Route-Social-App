import { HydratedDocument, model, Schema } from "mongoose";
import { NotificationTargetTypeEnum, NotificationTypeEnum } from "../enum";
import { INotification } from "../interface";

export type TNotificationDoc = HydratedDocument<INotification>;

const schema = new Schema<INotification>(
  {
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    type: { type: String, enum: Object.values(NotificationTypeEnum), required: true },
    targetId: { type: Schema.Types.ObjectId, required: true },
    targetType: { type: String, enum: Object.values(NotificationTargetTypeEnum), required: true },
    isRead: { type: Boolean, default: false },
    readAt: Date,
  },
  { timestamps: true },
);

schema.index({ recipientId: 1, createdAt: -1 });
schema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = model<INotification>("Notification", schema);
