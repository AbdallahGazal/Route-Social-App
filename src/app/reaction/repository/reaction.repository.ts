import { injectable } from "tsyringe";
import { Types } from "mongoose";
import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { IReaction } from "../interface";
import { Reaction, TReactionDoc } from "../model/reaction.model";
import { ReactionTargetModelEnum, ReactionTypeEnum } from "../enum";

@injectable()
export class ReactionRepository extends AbstractRepository<IReaction> {
  constructor() { super(Reaction); }

  findForUser(userId: string, refId: string, onModel: ReactionTargetModelEnum) {
    return Reaction.findOne({ userId, refId, onModel });
  }

  async createOrGet(data: IReaction): Promise<{ reaction: TReactionDoc; created: boolean }> {
    try {
      const reaction = await Reaction.create(data);
      return { reaction, created: true };
    } catch (error) {
      if ((error as { code?: number })?.code !== 11000) throw error;
      const reaction = await Reaction.findOne({ userId: data.userId, refId: data.refId, onModel: data.onModel });
      if (!reaction) throw error;
      return { reaction, created: false };
    }
  }

  async updateType(id: string, type: ReactionTypeEnum): Promise<TReactionDoc | null> {
    return Reaction.findByIdAndUpdate(id, { $set: { type } }, { new: true });
  }

  async removeForUser(userId: string, refId: string, onModel: ReactionTargetModelEnum): Promise<boolean> {
    const result = await Reaction.deleteOne({ userId, refId, onModel });
    return result.deletedCount > 0;
  }

  async counts(refId: string, onModel: ReactionTargetModelEnum): Promise<Record<ReactionTypeEnum, number>> {
    const rows = await Reaction.aggregate<{ _id: ReactionTypeEnum; count: number }>([
      { $match: { refId: new Types.ObjectId(refId), onModel } },
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]);
    const result = Object.fromEntries(Object.values(ReactionTypeEnum).map((type) => [type, 0])) as Record<ReactionTypeEnum, number>;
    for (const row of rows) result[row._id] = row.count;
    return result;
  }

  deleteForComments(ids: string[]) {
    return Reaction.deleteMany({ onModel: ReactionTargetModelEnum.COMMENT, refId: { $in: ids } });
  }
}
