import { Types } from "mongoose";
import { injectable } from "tsyringe";
import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { IFriendList } from "../interface";
import { FriendListModel } from "../model/friend-list.model";

@injectable()
export class FriendListRepository extends AbstractRepository<IFriendList> {
  constructor() {
    super(FriendListModel);
  }

  // friends of the given friends (excluding `excludeIds`: self, existing
  // friends, blocked users, pending requests), ranked by mutual-friend count
  async findFriendsOfFriends(
    friendIds: string[],
    excludeIds: string[],
    limit: number,
  ): Promise<{ _id: Types.ObjectId; mutualFriends: number }[]> {
    if (friendIds.length === 0) return [];
    // aggregation pipelines don't cast — build the ObjectIds explicitly
    const friendObjectIds = friendIds.map((id) => new Types.ObjectId(id));
    const excludeObjectIds = excludeIds.map((id) => new Types.ObjectId(id));
    return (await FriendListModel.aggregate([
      {
        $match: {
          userId: { $in: friendObjectIds },
          friendId: { $nin: excludeObjectIds },
        },
      },
      {
        $group: {
          _id: "$friendId",
          mutualFriends: { $sum: 1 },
        },
      },
      { $sort: { mutualFriends: -1 } },
      { $limit: limit },
    ])) as { _id: Types.ObjectId; mutualFriends: number }[];
  }
}
