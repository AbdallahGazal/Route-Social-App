import { NextFunction, Request, Response } from "express";
import { UserService } from "../service/user.service";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { CreateFriendRequestDto, SuggestionQueryDto } from "../dto";

@injectable()
export class UserController {
  constructor(
    @inject(TOKENS.UserService) private readonly userService: UserService,
  ) {}
  getUserById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await this.userService.getUserById(req.params.userId as string);
      res.status(200).json({
        message: "User retrieved successfully",
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  };
  uploadProfilePic = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      await this.userService.uploadProfilePicture(
        req.file as Express.Multer.File,
        req.user?.id as string,
      );
      res.status(201).json({
        message: "Profile picture uploaded successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };
  deleteProfilePic = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      await this.userService.deleteProfilePicture(req.user?.id as string);
      res.status(200).json({
        message: "Profile picture deleted successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };
  generatePresignedUrl = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const { fileName, contentType } = req.body;
      const url = await this.userService.genereatePresignedUrl(
        { mimetype: contentType, originalname: fileName },
        req.user?.id as string,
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
  createFriendRequest = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const friendRequestDto: CreateFriendRequestDto = {
        receiverId: req.body.receiverId,
      };
      const message = await this.userService.createFriendRequest(
        req.user?.id as string,
        friendRequestDto,
      );
      res.status(201).json({
        message,
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  acceptFriendRequest = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      await this.userService.acceptFriendRequest(
        req.user?.id as string,
        { requestId: req.params.requestId as string },
      );
      res.status(200).json({
        message: "Friend request accepted successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  declineOrCancelFriendRequest = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      await this.userService.declineOrCancelFriendRequest(
        req.user?.id as string,
        req.params.requestId as string,
      );
      res.status(200).json({
        message: "Friend request declined or canceled successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  getFriendRequests = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ) => {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 50;
      const incoming = req.query.incoming === "true";      

      const result = await this.userService.getFriendRequestsPaginated(
        req.user?.id as string,
        page,
        limit,
        incoming,
      );

      res.status(200).json({
        message: "Friend requests retrieved successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  blockUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const blockedUserId = req.params.blockedUserId as string;
      await this.userService.blockUser(req.user?.id as string, blockedUserId);
      res.status(200).json({
        message: "User blocked successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  unblockUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const blockedUserId = req.params.blockedUserId as string;
      await this.userService.unblockUser(req.user?.id as string, blockedUserId);
      res.status(200).json({
        message: "User unblocked successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  unfriendUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const friendId = req.params.friendId as string;
      await this.userService.unfriendUser(req.user?.id as string, friendId);
      res.status(200).json({
        message: "User unfriended successfully",
        success: true,
      });
    } catch (error) {
      next(error);
    }
  };

  getFriendList = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const page = parseInt(req.query.page as string, 10) || 1;
      const limit = parseInt(req.query.limit as string, 10) || 50;

      const result = await this.userService.getFriendsPaginated(
        req.user?.id as string,
        page,
        limit,
      );

      res.status(200).json({
        message: "Friend list retrieved successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };

  updateProfile = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await this.userService.updateProfile(
        req.user?.id as string,
        req.body,
      );
      res.status(200).json({
        message: "Profile updated successfully",
        success: true,
        data: user,
      });
    } catch (error) {
      next(error);
    }
  };

  getSuggestions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await this.userService.getSuggestions(
        req.user?.id as string,
        req.query as unknown as SuggestionQueryDto,
      );
      res.status(200).json({
        message: "Suggestions retrieved successfully",
        success: true,
        data: result,
      });
    } catch (error) {
      next(error);
    }
  };
}
