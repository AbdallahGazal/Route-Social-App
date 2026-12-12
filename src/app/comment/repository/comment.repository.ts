import { injectable } from "tsyringe";
import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { IComment } from "../interfaces";
import { Comment, TCommentDoc } from "../model/comment.model";

@injectable()
export class CommentRepository extends AbstractRepository<IComment> {
  constructor() {
    super(Comment);
  }

  async findById(id: string): Promise<TCommentDoc | null> {
    return await Comment.findOne({ _id: id }).populate(
      "userId",
      "userName profilePicUrl",
    );
  }

  // top-level comments of a post (parentId null/missing), newest first;
  // excludeUserIds hides comments of users the requester can't see
  async findTopLevelByPost(
    postId: string,
    page: number,
    limit: number,
    excludeUserIds: string[] = [],
  ): Promise<{ items: TCommentDoc[]; total: number }> {
    const filter = {
      postId,
      parentId: null,
      ...(excludeUserIds.length > 0
        ? { userId: { $nin: excludeUserIds } }
        : {}),
    };
    const [items, total] = await Promise.all([
      Comment.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("userId", "userName profilePicUrl"),
      Comment.countDocuments(filter),
    ]);
    return { items, total };
  }

  // direct children of any comment (works at every nesting depth),
  // oldest first — the FE expands deeper levels with the same endpoint;
  // excludeUserIds hides replies of users the requester can't see
  async findReplies(
    parentId: string,
    page: number,
    limit: number,
    excludeUserIds: string[] = [],
  ): Promise<{ items: TCommentDoc[]; total: number }> {
    const filter = {
      parentId,
      ...(excludeUserIds.length > 0
        ? { userId: { $nin: excludeUserIds } }
        : {}),
    };
    const [items, total] = await Promise.all([
      Comment.find(filter)
        .sort({ createdAt: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("userId", "userName profilePicUrl"),
      Comment.countDocuments(filter),
    ]);
    return { items, total };
  }

  // hard delete the comment + ALL descendants at any depth (multi-level
  // replies): BFS over parentId, then a single deleteMany
  async deleteCascade(commentId: string): Promise<{ ids: string[]; deletedCount: number }> {
    const descendantIds: string[] = [];
    let frontier: string[] = [commentId];
    while (frontier.length > 0) {
      const children = await Comment.find({ parentId: { $in: frontier } })
        .select("_id")
        .lean();
      frontier = children.map((child) => String(child._id));
      descendantIds.push(...frontier);
    }
    const ids = [commentId, ...descendantIds];
    const result = await Comment.deleteMany({ _id: { $in: ids } });
    return { ids, deletedCount: result.deletedCount ?? 0 };
  }

  async updateReactionsCount(commentId: string, delta: number): Promise<TCommentDoc | null> {
    return Comment.findByIdAndUpdate(commentId, { $inc: { reactionsCount: delta } }, { new: true });
  }
}
