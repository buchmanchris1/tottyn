import { z } from "zod";
import { templateSchema, type TemplateFieldData } from "../template/schema";

export const subjectLimit = 78;
export const subjectSchema = templateSchema.safeExtend({
  body: z.string().trim().min(1, "Enter a subject.")
    .max(subjectLimit, "Use 78 characters or fewer.")
    .regex(/^[^\r\n]+$/, "Use a single line."),
});

export type SubjectFormData = { name: string; subject: string; fields?: TemplateFieldData[] };

export function subjectFields(subject?: SubjectFormData): TemplateFieldData[] {
  return subject?.fields ?? (subject?.subject.includes("{{input}}")
    ? [{ key: "input", label: "Subject input", type: "Text", maxCharacters: "", required: true }]
    : []);
}
