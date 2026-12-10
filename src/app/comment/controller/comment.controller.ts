import { NextFunction, Request, Response } from "express";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { CommentService } from "../service/comment.service";
import { CommentQueryDto } from "../dto";

@injectable()
export class CommentController {
  constructor(
    @inject(TOKENS.CommentService)
    private readonly commentService: CommentService,
  ) {}

  createComment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const comment = await this.commentService.create(
        req.body,
        req.user?.id as string,
      );
      res.status(201).json({
        message: "Comment created successfully",
        success: true,
        data: comment,
      });
    } catch (error) {
      next(error);
    }
  };

  updateComment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const comment = await this.commentService.update(
        req.params.id as string,
        req.user?.id as string,
        req.body,
      );
      res.status(200).json({
        message: "Comment updated successfully",
        success: true,
        data: comment,
      });
    } catch (error) {
      next(error);
    }
  };

  deleteComment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.commentService.remove(
        req.params.id as string,
        req.user?.id as string,
      );
      res.status(200).json({
        message: "Comment deleted successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  getComments = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.commentService.getComments(
        req.params.postId as string,
        req.user?.id as string,
        req.query as unknown as CommentQueryDto,
      );
      res.status(200).json({
        message: "Comments fetched successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getReplies = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.commentService.getReplies(
        req.params.id as string,
        req.user?.id as string,
        req.query as unknown as CommentQueryDto,
      );
      res.status(200).json({
        message: "Replies fetched successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getComment = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const comment = await this.commentService.getSingleComment(
        req.params.id as string,
        req.user?.id as string,
      );
      res.status(200).json({
        message: "Comment fetched successfully",
        success: true,
        data: comment,
      });
    } catch (error) {
      next(error);
    }
  };
}
