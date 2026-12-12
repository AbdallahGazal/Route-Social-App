import { z } from "zod";
import { ReactionTypeEnum } from "../enum";

export const SetReactionSchema = z.object({
  type: z.enum([ReactionTypeEnum.LIKE, ReactionTypeEnum.LOVE, ReactionTypeEnum.CARE, ReactionTypeEnum.ANGRY]),
});

export type SetReactionDto = z.infer<typeof SetReactionSchema>;
