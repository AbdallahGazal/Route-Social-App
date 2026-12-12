import { Types } from "mongoose";
import { ReactionTargetModelEnum, ReactionTypeEnum } from "../enum";

export interface IReaction {
  userId: Types.ObjectId;
  refId: Types.ObjectId;
  onModel: ReactionTargetModelEnum;
  type: ReactionTypeEnum;
  createdAt?: Date;
  updatedAt?: Date;
}
