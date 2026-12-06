import { HydratedDocument, model, Schema } from "mongoose";
import { IComment } from "../interfaces";

export type TCommentDoc = HydratedDocument<IComment>;

const schema: Schema<IComment> = new Schema<IComment>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    postId: {
      type: Schema.Types.ObjectId,
      ref: "Post",
      required: true,
    },
    content: {
      type: String,
      required: true,
      maxlength: 1000,
    },
    parentId: {
      type: Schema.Types.ObjectId,
      ref: "Comment",
    },
    reactionsCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  },
);

// covers findTopLevelByPost ({ postId, parentId: null }) and
// findReplies ({ parentId }) + their sorts
schema.index({ postId: 1, parentId: 1, createdAt: 1 });

export const Comment = model<IComment>("Comment", schema);
