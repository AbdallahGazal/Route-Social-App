import { HydratedDocument, model, Schema } from "mongoose";
import { IPost } from "../interface";

export type TPostDoc = HydratedDocument<IPost>;

const schema: Schema<IPost> = new Schema(
  {
    content: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 200,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    attachments: {
      type: [String],
      default: [],
    },
    commentsCount: {
      type: Number,
      default: 0,
    },
    reactionsCount: {
      type: Number,
      default: 0,
    },
    allowComments: {
      type: Boolean,
      default: true,
    },
    isDeleted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  },
);

schema.index({ userId: 1, createdAt: -1 });
schema.index({ isDeleted: 1, createdAt: -1 });

export const Post = model<IPost>("Post", schema);
