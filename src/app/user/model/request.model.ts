import { model, Schema } from "mongoose";
import { IFriendRequest } from "../interface";

const schema = new Schema<IFriendRequest>(
  {
    senderId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receiverId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);

export const FriendRequestModel = model<IFriendRequest>("FriendRequest", schema);
