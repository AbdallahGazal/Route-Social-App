import { model, Schema } from "mongoose";
import { IBlockList } from "../interface";

const schema = new Schema<IBlockList>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    blockedUserId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  },
);
export const BlockListModel = model<IBlockList>("BlockList", schema);