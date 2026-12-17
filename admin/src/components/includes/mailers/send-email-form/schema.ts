import type { MailProfileData } from "@/components/includes/mail-profiles/management/data";
import { subjectFields, subjectLimit } from "@/components/includes/mail-profiles/management/modals/subject/schema";
import { z } from "zod";
import { otherOption } from "./data";

export const composeSchema = (templates: MailProfileData["templates"] = [], subjects: MailProfileData["subjects"] = []) => z
  .object({
    profile: z.string(),
    recipient: z
      .string()
      .trim()
      .email("Enter a valid recipient email address."),
    template: z.string().min(1, "Select a template."),
    senderName: z.string().min(1, "Select a from name."),
    subject: z.string().min(1, "Select a subject."),
    customName: z.string().trim(),
    customSubject: z.string().trim(),
    fields: z.record(z.string(), z.string()),
    subjectFields: z.record(z.string(), z.string()),
  })
  .superRefine((values, ctx) => {
    if (values.senderName === otherOption && !values.customName) {
      ctx.addIssue({
        code: "custom",
        path: ["customName"],
        message: "Enter a from name.",
      });
    }
    if (
      values.subject === otherOption &&
      (!values.customSubject || values.customSubject.length > 78)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["customSubject"],
        message: "Enter a subject between 1 and 78 characters.",
      });
    }

    const selectedSubject = subjects.find(({ id }) => id === values.subject);
    const groups = [
      { name: "fields", definitions: templates.find(({ id }) => id === values.template)?.fields ?? [] },
      { name: "subjectFields", definitions: subjectFields(selectedSubject) },
    ] as const;
    for (const { name, definitions } of groups) for (const field of definitions) {
      const value = (name === "subjectFields"
        ? values.fields[field.key] ?? values.subjectFields[field.key]
        : values.fields[field.key])?.trim() ?? "";
      const limit = Number(field.maxCharacters);
      let message: string | undefined;
      if (!value) {
        if (field.required) message = "This field is required.";
      } else if (name === "subjectFields" && /[\r\n]/.test(value)) {
        message = "Use a single line.";
      } else if (limit && value.length > limit) {
        message = `Use at most ${limit} characters.`;
      } else if (
        field.type === "Email" &&
        !z.email().safeParse(value).success
      ) {
        message = "Enter a valid email address.";
      } else if (
        field.type === "URL" &&
        !z.url({ protocol: /^https?$/ }).safeParse(value).success
      ) {
        message = "Enter a valid HTTP or HTTPS URL.";
      } else if (field.type === "Number" && !Number.isFinite(Number(value))) {
        message = "Enter a valid number.";
      } else if (
        field.type === "Date" &&
        !z.iso.date().safeParse(value).success
      ) {
        message = "Enter a valid date.";
      }
      if (message)
        ctx.addIssue({ code: "custom", path: [Object.hasOwn(values.fields, field.key) ? "fields" : name, field.key], message });
    }
    const rendered = selectedSubject?.subject.replace(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g, (_, key: string) =>
      (values.fields[key] ?? values.subjectFields[key] ?? "").trim());
    if (rendered && rendered.length > subjectLimit) {
      ctx.addIssue({ code: "custom", path: ["subject"], message: "The completed subject exceeds 78 characters." });
    }
  });

export type ComposeFormData = z.infer<ReturnType<typeof composeSchema>>;
