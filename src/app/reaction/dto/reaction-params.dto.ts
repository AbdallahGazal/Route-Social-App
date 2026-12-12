import { z } from "zod";
import { ReactionTargetModelEnum } from "../enum";

export const ReactionParamsSchema = z.object({
  targetType: z.enum([ReactionTargetModelEnum.POST, ReactionTargetModelEnum.COMMENT]),
  targetId: z.string().regex(/^[0-9a-fA-F]{24}$/, "Invalid target ID"),
});

export type ReactionParamsDto = z.infer<typeof ReactionParamsSchema>;
