import { z } from "zod";

export const subjectLimit = 78;

export const subjectSchema = z.object({
  name: z.string().trim().min(1, "Enter a subject name."),
  subject: z
    .string()
    .max(subjectLimit, "Use 78 characters or fewer.")
    .trim()
    .min(1, "Enter a subject."),
});

export type SubjectFormData = z.infer<typeof subjectSchema>;
