import { Types } from "mongoose";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { IPost } from "../interface";
import { TPostDoc } from "../model/post.model";
import { notPostOwner, postNotExist } from "../errors";
import {
  CreatePostDto,
  PostQueryDto,
  PresignedAttachmentDto,
  UpdatePostDto,
} from "../dto";
import { PostRepository } from "../repository/post.repository";
import { UserService } from "../../user/service/user.service";
import { RedisCacheProvider } from "../../../pkg/cache/redis";
import { S3CloudProvider } from "../../../pkg/cloud/s3.cloud";
import { NotificationService } from "../../notification/service/notification.service";

// post read cache keys: GET:/api/post (list) and GET:/api/post/:id (detail)
const POST_CACHE_PREFIX = "GET:/api/post";

@injectable()
export class PostService {
  constructor(
    @inject(TOKENS.PostRepository) private readonly postRepository: PostRepository,
    @inject(TOKENS.UserService) private readonly userService: UserService,
    @inject(TOKENS.CacheProvider) private readonly cacheProvider: RedisCacheProvider,
    @inject(TOKENS.CloudProvider) private readonly cloudProvider: S3CloudProvider,
    @inject(TOKENS.NotificationService) private readonly notificationService: NotificationService,
  ) {}

  create = async (
    createPostDto: CreatePostDto,
    userId: string,
  ): Promise<TPostDoc> => {
    const post = (await this.postRepository.create({
      ...createPostDto,
      userId: userId as unknown as Types.ObjectId,
    })) as TPostDoc;
    await this.invalidatePostCache();
    try {
      await this.notificationService.notifyPostToFriends(userId, post._id.toString());
    } catch (error) {
      console.error("[PostService] friend-post notification failed:", error);
    }
    return post;
  };

  update = async (
    postId: string,
    userId: string,
    updatePostDto: UpdatePostDto,
  ): Promise<TPostDoc> => {
    const post = await this.getPost(postId);
    if (this.getAuthorId(post) !== userId) throw notPostOwner;
    const updated = (await this.postRepository.update(
      { _id: postId },
      updatePostDto as Partial<IPost>,
    )) as TPostDoc;
    await this.invalidatePostCache();
    return updated;
  };

  delete = async (postId: string, userId: string): Promise<void> => {
    const post = await this.getPost(postId);
    if (this.getAuthorId(post) !== userId) throw notPostOwner;
    await this.postRepository.softDelete(postId);
    await this.invalidatePostCache();
  };

  getPost = async (postId: string, requesterId?: string): Promise<TPostDoc> => {
    const post = await this.postRepository.findById(postId);
    if (!post) throw postNotExist;
    // block/privacy guard — only applies when the requester isn't the author
    // (internal update/delete/presigned calls omit requesterId entirely)
    const authorId = this.getAuthorId(post);
    if (requesterId !== undefined && authorId !== requesterId) {
      await this.userService.assertCanViewAuthorPosts(
        requesterId,
        authorId as string,
      );
    }
    return post;
  };

  getPosts = async (
    { page, limit }: PostQueryDto,
    requesterId?: string,
  ) => {
    const safePage = page > 0 ? page : 1;
    const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
    // blocked (either direction) + private non-friend authors are filtered
    // out of the feed silently; no requester → unfiltered
    const excludeUserIds = requesterId
      ? await this.userService.getInvisibleAuthorIds(requesterId)
      : [];
    const result = await this.postRepository.findMany(safePage, safeLimit, excludeUserIds);
    return { ...result, page: safePage, limit: safeLimit };
  };

  // posts of one specific user (GET /post/user/:userId) — explicit errors:
  // unknown author → 404, blocked → 403, private non-friend → 403
  getUserPosts = async (
    targetUserId: string,
    requesterId: string,
    { page, limit }: PostQueryDto,
  ) => {
    const safePage = page > 0 ? page : 1;
    const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
    await this.userService.assertCanViewAuthorPosts(requesterId, targetUserId);
    const result = await this.postRepository.findByAuthor(
      targetUserId,
      safePage,
      safeLimit,
    );
    return { ...result, page: safePage, limit: safeLimit };
  };

  // posts authored by the authenticated user (GET /post/me)
  getMyPosts = async (userId: string, { page, limit }: PostQueryDto) => {
    const safePage = page > 0 ? page : 1;
    const safeLimit = Math.min(limit > 0 ? limit : 10, 50);
    const result = await this.postRepository.findByAuthor(userId, safePage, safeLimit);
    return { ...result, page: safePage, limit: safeLimit };
  };

  // post-first attachment flow: FE PUTs the file to S3 with this URL, then the
  // lambda pushes the final URL into the post's attachments array
  generateAttachmentPresignedUrl = async (
    postId: string,
    userId: string,
    { fileName, contentType }: PresignedAttachmentDto,
  ): Promise<{ url: string }> => {
    const post = await this.getPost(postId);
    if (this.getAuthorId(post) !== userId) throw notPostOwner;
    const url = await this.cloudProvider.generatePresignedUrl(
      { mimetype: contentType, originalname: fileName },
      `posts/${postId}`,
    );
    return { url };
  };

  // reads must not serve stale data after writes; the comment module
  // invalidates the same prefix when commentsCount changes
  private async invalidatePostCache(): Promise<void> {
    try {
      await this.cacheProvider.delByPrefix(POST_CACHE_PREFIX);
    } catch (error) {
      // a failed invalidation must never fail the write itself —
      // worst case the cache serves stale data until the TTL expires
      console.error("[PostService] post cache invalidation failed:", error);
    }
  }

  private getAuthorId(post: TPostDoc): string | undefined {
    const author = post.userId as unknown as Types.ObjectId | {
      _id?: Types.ObjectId;
    };
    return (author && "_id" in author ? author._id : author)?.toString();
  }
}
