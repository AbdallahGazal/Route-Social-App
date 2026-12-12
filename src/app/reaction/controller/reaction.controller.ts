import { NextFunction, Request, Response } from "express";
import { inject, injectable } from "tsyringe";
import { TOKENS } from "../../../lib/di/tokens";
import { ReactionParamsDto, SetReactionDto } from "../dto";
import { ReactionService } from "../service/reaction.service";

@injectable()
export class ReactionController {
  constructor(@inject(TOKENS.ReactionService) private readonly reactionService: ReactionService) {}

  set = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.reactionService.setReaction(req.user?.id as string, req.params as unknown as ReactionParamsDto, req.body as SetReactionDto);
      res.status(200).json({ message: "Reaction saved", success: true, data });
    } catch (error) { next(error); }
  };

  remove = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.reactionService.removeReaction(req.user?.id as string, req.params as unknown as ReactionParamsDto);
      res.status(200).json({ message: "Reaction removed", success: true, data });
    } catch (error) { next(error); }
  };

  summary = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.reactionService.getSummary(req.user?.id as string, req.params as unknown as ReactionParamsDto);
      res.status(200).json({ message: "Reactions fetched successfully", success: true, data });
    } catch (error) { next(error); }
  };
}
