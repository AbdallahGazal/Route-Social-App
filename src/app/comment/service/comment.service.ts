import { Types } from "mongoose";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { RedisCacheProvider } from "../../../pkg/cache/redis";
import { PostRepository } from "../../post/repository/post.repository";
import { TPostDoc } from "../../post/model/post.model";
import { userBlocked } from "../../user/errors";
import { UserService } from "../../user/service/user.service";
import { CommentQueryDto, CreateCommentDto, UpdateCommentDto } from "../dto";
import {
  commentNotExist,
  commentsNotAllowed,
  invalidCommentParent,
  notCommentOwner,
  postNotExist,
} from "../errors";
import { TCommentDoc } from "../model/comment.model";
import { CommentRepository } from "../repository/comment.repository";
import { NotificationService } from "../../notification/service/notification.service";
import { NotificationTargetTypeEnum, NotificationTypeEnum } from "../../notification/enum";
import { ReactionRepository } from "../../reaction/repository/reaction.repository";
import { ReactionTargetModelEnum } from "../../reaction/enum";

// post read cache keys: GET:/api/post (list) and GET:/api/post/:id (detail)
const POST_CACHE_PREFIX = "GET:/api/post";

@injectable()
export class CommentService {
  constructor(
    @inject(TOKENS.CommentRepository)
    private readonly commentRepository: CommentRepository,
    @inject(TOKENS.PostRepository)
    private readonly postRepository: PostRepository,
    @inject(TOKENS.UserService)
    private readonly userService: UserService,
    @inject(TOKENS.CacheProvider)
    private readonly cacheProvider: RedisCacheProvider,
    @inject(TOKENS.NotificationService)
    private readonly notificationService: NotificationService,
    @inject(TOKENS.ReactionRepository)
    private readonly reactionRepository: ReactionRepository,
  ) {}

  create = async (
    createCommentDto: CreateCommentDto,
    userId: string,
  ): Promise<TCommentDoc> => {
    const post = await this.postRepository.findById(createCommentDto.postId);
    if (!post) throw postNotExist;
    if (post.allowComments === false) throw commentsNotAllowed;

    // you can't comment on a post whose author you can't see
    // (blocked / private non-friend) — your own posts always pass
    const postAuthorId = this.getPostAuthorId(post);
    if (postAuthorId !== userId) {
      await this.userService.assertCanViewAuthorPosts(
        userId,
        postAuthorId as string,
      );
    }

    // multi-level: the parent may be a top-level comment or a reply (any
    // depth) — it only has to exist and belong to the same post
    let parentAuthorId: string | undefined;
    if (createCommentDto.parentId) {
      const parent = await this.commentRepository.findById(
        createCommentDto.parentId,
      );
      if (!parent) throw commentNotExist;
      if (this.getPostId(parent) !== createCommentDto.postId)
        throw invalidCommentParent;
      // you can't reply on a blocked user's comment or reply
      parentAuthorId = this.getAuthorId(parent);
      if (
        parentAuthorId !== userId &&
        (await this.userService.isBlockedEitherDirection(
          userId,
          parentAuthorId as string,
        ))
      ) {
        throw userBlocked;
      }
    }

    const comment = (await this.commentRepository.create({
      ...createCommentDto,
      userId: userId as unknown as Types.ObjectId,
      postId: createCommentDto.postId as unknown as Types.ObjectId,
      parentId: createCommentDto.parentId as unknown as Types.ObjectId,
    })) as TCommentDoc;

    await this.postRepository.updateCommentsCount(createCommentDto.postId, 1);
    await this.invalidatePostCache();
    const recipientIds = [postAuthorId, ...(parentAuthorId ? [parentAuthorId] : [])]
      .filter((id): id is string => Boolean(id));
    try {
      await this.notificationService.notify({
        senderId: userId,
        recipientIds,
        type: createCommentDto.parentId
          ? NotificationTypeEnum.COMMENT_REPLIED
          : NotificationTypeEnum.POST_COMMENTED,
        targetId: createCommentDto.parentId ?? createCommentDto.postId,
        targetType: createCommentDto.parentId
          ? NotificationTargetTypeEnum.COMMENT
          : NotificationTargetTypeEnum.POST,
      });
    } catch (error) {
      console.error("[CommentService] comment notification failed:", error);
    }
    return comment;
  };

  update = async (
    commentId: string,
    userId: string,
    updateCommentDto: UpdateCommentDto,
  ): Promise<TCommentDoc> => {
    const comment = await this.getComment(commentId);
    if (this.getAuthorId(comment) !== userId) throw notCommentOwner;
    await this.commentRepository.update(
      { _id: commentId },
      { content: updateCommentDto.content },
    );
    return await this.getComment(commentId);
  };

  remove = async (commentId: string, userId: string): Promise<void> => {
    const comment = await this.getComment(commentId);
    const postId = this.getPostId(comment) as string;
    const commentAuthorId = this.getAuthorId(comment);

    // Both the comment author and the author of its post may remove it.
    if (commentAuthorId !== userId) {
      const post = await this.postRepository.findById(postId);
      if (!post || this.getPostAuthorId(post) !== userId) {
        throw notCommentOwner;
      }
    }

    const { ids: deletedIds, deletedCount } = await this.commentRepository.deleteCascade(commentId);
    await this.reactionRepository.deleteForComments(deletedIds);
    await this.postRepository.updateCommentsCount(postId, -deletedCount);
    await this.invalidatePostCache();
  };

  getSingleComment = async (
    commentId: string,
    requesterId: string,
  ): Promise<TCommentDoc> => {
    const comment = await this.getComment(commentId);

    // Apply the same restrictions as the replies endpoint: comments by a
    // blocked user are not visible, and the parent post must be visible too.
    const commentAuthorId = this.getAuthorId(comment);
    if (
      commentAuthorId !== requesterId &&
      (await this.userService.isBlockedEitherDirection(
        requesterId,
        commentAuthorId as string,
      ))
    ) {
      throw userBlocked;
    }

    const post = await this.postRepository.findById(
      this.getPostId(comment) as string,
    );
    if (!post) throw postNotExist;
    const postAuthorId = this.getPostAuthorId(post);
    if (postAuthorId !== requesterId) {
      await this.userService.assertCanViewAuthorPosts(
        requesterId,
        postAuthorId as string,
      );
    }

    return comment;
  };

  getComments = async (
    postId: string,
    requesterId: string,
    { page, limit }: CommentQueryDto,
  ) => {
    const post = await this.postRepository.findById(postId);
    if (!post) throw postNotExist;
    // a private post's thread is only readable by the author's friends
    const postAuthorId = this.getPostAuthorId(post);
    if (postAuthorId !== requesterId) {
      await this.userService.assertCanViewAuthorPosts(
        requesterId,
        postAuthorId as string,
      );
    }
    const safePage = page > 0 ? page : 1;
    const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
    // comments of users the requester blocked (or is blocked by) are
    // hidden from the thread
    const excludeUserIds = await this.userService.getBlockedEitherDirectionIds(
      requesterId,
    );
    const result = await this.commentRepository.findTopLevelByPost(
      postId,
      safePage,
      safeLimit,
      excludeUserIds,
    );
    return { ...result, page: safePage, limit: safeLimit };
  };

  getReplies = async (
    commentId: string,
    requesterId: string,
    { page, limit }: CommentQueryDto,
  ) => {
    const comment = await this.getComment(commentId);
    // can't view replies under a blocked user's comment/reply
    const parentAuthorId = this.getAuthorId(comment);
    if (
      parentAuthorId !== requesterId &&
      (await this.userService.isBlockedEitherDirection(
        requesterId,
        parentAuthorId as string,
      ))
    ) {
      throw userBlocked;
    }
    // the thread's post must be visible to the requester as well
    const post = await this.postRepository.findById(
      this.getPostId(comment) as string,
    );
    if (!post) throw postNotExist;
    const postAuthorId = this.getPostAuthorId(post);
    if (postAuthorId !== requesterId) {
      await this.userService.assertCanViewAuthorPosts(
        requesterId,
        postAuthorId as string,
      );
    }
    const safePage = page > 0 ? page : 1;
    const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
    const excludeUserIds = await this.userService.getBlockedEitherDirectionIds(
      requesterId,
    );
    const result = await this.commentRepository.findReplies(
      commentId,
      safePage,
      safeLimit,
      excludeUserIds,
    );
    return { ...result, page: safePage, limit: safeLimit };
  };

  private async getComment(commentId: string): Promise<TCommentDoc> {
    const comment = await this.commentRepository.findById(commentId);
    if (!comment) throw commentNotExist;
    return comment;
  }

  // comment/reply writes change Post.commentsCount → post caches go stale
  private async invalidatePostCache(): Promise<void> {
    try {
      await this.cacheProvider.delByPrefix(POST_CACHE_PREFIX);
    } catch (error) {
      // a failed invalidation must never fail the write itself —
      // worst case the cache serves stale data until the TTL expires
      console.error("[CommentService] post cache invalidation failed:", error);
    }
  }

  // handles both populated docs and raw ObjectIds (same pattern as PostService)
  private getAuthorId(comment: TCommentDoc): string | undefined {
    const author = comment.userId as unknown as Types.ObjectId | {
      _id?: Types.ObjectId;
    };
    return (author && "_id" in author ? author._id : author)?.toString();
  }

  // same pattern as PostService.getAuthorId — post.userId is populated
  private getPostAuthorId(post: TPostDoc): string | undefined {
    const author = post.userId as unknown as Types.ObjectId | {
      _id?: Types.ObjectId;
    };
    return (author && "_id" in author ? author._id : author)?.toString();
  }

  private getPostId(comment: TCommentDoc): string | undefined {
    const postId = comment.postId as unknown as Types.ObjectId | {
      _id?: Types.ObjectId;
    };
    return (postId && "_id" in postId ? postId._id : postId)?.toString();
  }
}
