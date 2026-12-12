import { HydratedDocument, model, Schema } from "mongoose";
import { ReactionTargetModelEnum, ReactionTypeEnum } from "../enum";
import { IReaction } from "../interface";

export type TReactionDoc = HydratedDocument<IReaction>;

const schema = new Schema<IReaction>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    refId: { type: Schema.Types.ObjectId, required: true },
    onModel: { type: String, enum: Object.values(ReactionTargetModelEnum), required: true },
    type: { type: String, enum: Object.values(ReactionTypeEnum), required: true },
  },
  { timestamps: true },
);

schema.index({ userId: 1, refId: 1, onModel: 1 }, { unique: true });
schema.index({ onModel: 1, refId: 1 });

export const Reaction = model<IReaction>("Reaction", schema);
