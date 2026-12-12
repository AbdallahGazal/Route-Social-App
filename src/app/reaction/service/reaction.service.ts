import { Types } from "mongoose";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { NotificationService } from "../../notification/service/notification.service";
import { NotificationTargetTypeEnum, NotificationTypeEnum } from "../../notification/enum";
import { CommentRepository } from "../../comment/repository/comment.repository";
import { PostRepository } from "../../post/repository/post.repository";
import { ReactionRepository } from "../repository/reaction.repository";
import { ReactionTargetModelEnum } from "../enum";
import { ReactionParamsDto, SetReactionDto } from "../dto";
import { reactionTargetNotFound } from "../errors";
import { UserService } from "../../user/service/user.service";
import { userBlocked } from "../../user/errors";

@injectable()
export class ReactionService {
  constructor(
    @inject(TOKENS.ReactionRepository) private readonly reactionRepository: ReactionRepository,
    @inject(TOKENS.PostRepository) private readonly postRepository: PostRepository,
    @inject(TOKENS.CommentRepository) private readonly commentRepository: CommentRepository,
    @inject(TOKENS.UserService) private readonly userService: UserService,
    @inject(TOKENS.NotificationService) private readonly notificationService: NotificationService,
  ) {}

  setReaction = async (userId: string, params: ReactionParamsDto, dto: SetReactionDto) => {
    const target = await this.resolveTarget(userId, params);
    const current = await this.reactionRepository.findForUser(userId, params.targetId, params.targetType);
    if (current) {
      if (current.type !== dto.type) await this.reactionRepository.updateType(current._id.toString(), dto.type);
      return { status: current.type === dto.type ? "unchanged" : "changed", type: dto.type };
    }

    const result = await this.reactionRepository.createOrGet({
      userId: new Types.ObjectId(userId),
      refId: new Types.ObjectId(params.targetId),
      onModel: params.targetType,
      type: dto.type,
    });
    if (result.created) {
      await this.updateCount(params.targetType, params.targetId, 1);
      if (target.authorId !== userId) {
        try {
          await this.notificationService.notify({
            senderId: userId,
            recipientIds: [target.authorId],
            type: params.targetType === ReactionTargetModelEnum.POST
              ? NotificationTypeEnum.POST_REACTED
              : NotificationTypeEnum.COMMENT_REACTED,
            targetId: params.targetId,
            targetType: params.targetType === ReactionTargetModelEnum.POST
              ? NotificationTargetTypeEnum.POST
              : NotificationTargetTypeEnum.COMMENT,
          });
        } catch (error) {
          console.error("[ReactionService] notification failed:", error);
        }
      }
      return { status: "created", type: dto.type };
    }
    if (result.reaction.type !== dto.type) await this.reactionRepository.updateType(result.reaction._id.toString(), dto.type);
    return { status: result.reaction.type === dto.type ? "unchanged" : "changed", type: dto.type };
  };

  removeReaction = async (userId: string, params: ReactionParamsDto) => {
    await this.resolveTarget(userId, params);
    const removed = await this.reactionRepository.removeForUser(userId, params.targetId, params.targetType);
    if (removed) await this.updateCount(params.targetType, params.targetId, -1);
    return { removed };
  };

  getSummary = async (userId: string, params: ReactionParamsDto) => {
    await this.resolveTarget(userId, params);
    const [counts, mine] = await Promise.all([
      this.reactionRepository.counts(params.targetId, params.targetType),
      this.reactionRepository.findForUser(userId, params.targetId, params.targetType),
    ]);
    return { total: Object.values(counts).reduce((sum, count) => sum + count, 0), counts, myReaction: mine?.type ?? null };
  };

  private resolveTarget = async (userId: string, params: ReactionParamsDto): Promise<{ authorId: string }> => {
    if (params.targetType === ReactionTargetModelEnum.POST) {
      const post = await this.postRepository.findById(params.targetId);
      if (!post) throw reactionTargetNotFound;
      await this.userService.assertCanViewAuthorPosts(userId, this.getId(post.userId));
      return { authorId: this.getId(post.userId) };
    }
    const comment = await this.commentRepository.findById(params.targetId);
    if (!comment) throw reactionTargetNotFound;
    const commentAuthorId = this.getId(comment.userId);
    if (commentAuthorId !== userId && await this.userService.isBlockedEitherDirection(userId, commentAuthorId)) throw userBlocked;
    const post = await this.postRepository.findById(this.getId(comment.postId));
    if (!post) throw reactionTargetNotFound;
    await this.userService.assertCanViewAuthorPosts(userId, this.getId(post.userId));
    return { authorId: commentAuthorId };
  };

  private getId(value: unknown): string {
    if (value && typeof value === "object" && "_id" in value) return String((value as { _id: unknown })._id);
    return String(value);
  }

  private updateCount = async (targetType: ReactionTargetModelEnum, targetId: string, delta: number) => {
    if (targetType === ReactionTargetModelEnum.POST) await this.postRepository.updateReactionsCount(targetId, delta);
    else await this.commentRepository.updateReactionsCount(targetId, delta);
  };
}
