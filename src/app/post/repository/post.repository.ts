import { injectable } from "tsyringe";
import { AbstractRepository } from "../../../lib/db/abstract.repository";
import { IPost } from "../interface";
import { Post, TPostDoc } from "../model/post.model";

@injectable()
export class PostRepository extends AbstractRepository<IPost> {
  constructor() {
    super(Post);
  }

  async findById(id: string): Promise<TPostDoc | null> {
    return await Post.findOne({ _id: id, isDeleted: { $ne: true } }).populate(
      "userId",
      "userName profilePicUrl",
    );
  }

  async findMany(
    page: number,
    limit: number,
    excludeUserIds: string[] = [],
  ): Promise<{ items: TPostDoc[]; total: number }> {
    // hide authors the requester can't see (blocked / private non-friend)
    const filter = {
      isDeleted: { $ne: true },
      ...(excludeUserIds.length > 0
        ? { userId: { $nin: excludeUserIds } }
        : {}),
    };
    const [items, total] = await Promise.all([
      Post.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("userId", "userName profilePicUrl"),
      Post.countDocuments(filter),
    ]);
    return { items, total };
  }

  // posts of one author — the caller (service) has already enforced
  // block/privacy visibility on the author before calling this
  async findByAuthor(
    userId: string,
    page: number,
    limit: number,
  ): Promise<{ items: TPostDoc[]; total: number }> {
    const filter = { userId, isDeleted: { $ne: true } };
    const [items, total] = await Promise.all([
      Post.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .populate("userId", "userName profilePicUrl"),
      Post.countDocuments(filter),
    ]);
    return { items, total };
  }

  async softDelete(id: string): Promise<TPostDoc | null> {
    return await Post.findOneAndUpdate(
      { _id: id },
      { isDeleted: true },
      { new: true },
    );
  }

  // used by the comment module to keep Post.commentsCount in sync
  async updateCommentsCount(
    postId: string,
    delta: number,
  ): Promise<TPostDoc | null> {
    return await Post.findByIdAndUpdate(
      postId,
      { $inc: { commentsCount: delta } },
      { new: true },
    );
  }

  async updateReactionsCount(postId: string, delta: number): Promise<TPostDoc | null> {
    return Post.findByIdAndUpdate(postId, { $inc: { reactionsCount: delta } }, { new: true });
  }
}
