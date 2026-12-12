import Router from "express";
import { authGuard } from "../../lib/auth/auth.guard";
import { TOKENS } from "../../lib/di/tokens";
import container from "../../lib/di/container";
import { validate } from "../../lib/validation/validate";
import { ReactionController } from "./controller/reaction.controller";
import { ReactionParamsSchema, SetReactionSchema } from "./dto";

export const reactionRouter = Router();
const controller = container.resolve<ReactionController>(TOKENS.ReactionController);

reactionRouter.get("/:targetType/:targetId", authGuard, validate({ params: ReactionParamsSchema }), controller.summary);
reactionRouter.put("/:targetType/:targetId", authGuard, validate({ params: ReactionParamsSchema, body: SetReactionSchema }), controller.set);
reactionRouter.delete("/:targetType/:targetId", authGuard, validate({ params: ReactionParamsSchema }), controller.remove);
