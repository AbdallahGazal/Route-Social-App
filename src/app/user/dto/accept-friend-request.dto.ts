import { z } from "zod";

export const AcceptFriendRequestSchema = z.object({
  requestId: z
    .string()
    .trim()
    .length(24, "Invalid requestId length. Must be 24 characters."),
});

export type AcceptFriendRequestDto = z.infer<typeof AcceptFriendRequestSchema>;
