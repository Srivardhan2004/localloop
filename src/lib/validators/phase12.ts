import { z } from "zod";

export const askAssistantSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, "Please type a question (at least 2 characters).")
    .max(500, "Question must be 500 characters or fewer."),
});
