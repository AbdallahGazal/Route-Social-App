import { z } from "zod";

export const FriendRequestSchema = z.object({
  receiverId: z.string().trim().length(24, "Invalid receiverId length. Must be 24 characters."),
});

export type CreateFriendRequestDto = z.infer<typeof FriendRequestSchema>;