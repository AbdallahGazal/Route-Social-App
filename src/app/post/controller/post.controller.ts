import { NextFunction, Request, Response } from "express";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { PostService } from "../service/post.service";
import { PostQueryDto } from "../dto";

@injectable()
export class PostController {
  constructor(
    @inject(TOKENS.PostService) private readonly postService: PostService,
  ) {}

  createPost = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const post = await this.postService.create(req.body, req.user?.id as string);
      res.status(201).json({
        message: "Post created successfully",
        success: true,
        data: post,
      });
    } catch (error) {
      next(error);
    }
  };

  updatePost = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const post = await this.postService.update(
        req.params.id as string,
        req.user?.id as string,
        req.body,
      );
      res.status(200).json({
        message: "Post updated successfully",
        success: true,
        data: post,
      });
    } catch (error) {
      next(error);
    }
  };

  deletePost = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.postService.delete(req.params.id as string, req.user?.id as string);
      res.status(200).json({
        message: "Post deleted successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  getPost = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const post = await this.postService.getPost(
        req.params.id as string,
        req.user?.id as string,
      );
      res.status(200).json({
        message: "Post fetched successfully",
        success: true,
        data: post,
      });
    } catch (error) {
      next(error);
    }
  };

  getPosts = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.postService.getPosts(
        req.query as unknown as PostQueryDto,
        req.user?.id as string,
      );
      res.status(200).json({
        message: "Posts fetched successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getUserPosts = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.postService.getUserPosts(
        req.params.userId as string,
        req.user?.id as string,
        req.query as unknown as PostQueryDto,
      );
      res.status(200).json({
        message: "User posts fetched successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  getMyPosts = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.postService.getMyPosts(
        req.user?.id as string,
        req.query as unknown as PostQueryDto,
      );
      res.status(200).json({
        message: "Your posts fetched successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  generateAttachmentPresignedUrl = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const { url } = await this.postService.generateAttachmentPresignedUrl(
        req.params.id as string,
        req.user?.id as string,
        req.body,
      );
      res.status(200).json({
        message: "Presigned URL generated successfully",
        success: true,
        data: { url },
      });
    } catch (error) {
      next(error);
    }
  };
}
