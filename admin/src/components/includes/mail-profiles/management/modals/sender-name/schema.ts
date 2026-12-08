import { z } from "zod";

export const senderNameSchema = z.object({
  name: z.string().trim().min(1, "Enter a sender name."),
});

export type SenderNameFormData = z.infer<typeof senderNameSchema>;
