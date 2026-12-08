import { templates } from "@/components/includes/mail-profiles/management/modals/template/data";
import { z } from "zod";
import { otherOption } from "./data";

export const composeSchema = z
  .object({
    profile: z.string(),
    recipient: z
      .string()
      .trim()
      .email("Enter a valid recipient email address."),
    template: z.string().min(1, "Select a template."),
    senderName: z.string().min(1, "Select a from name."),
    senderEmail: z.string().min(1, "Select a from email address."),
    subject: z.string().min(1, "Select a subject."),
    replyTo: z.string(),
    customName: z.string().trim(),
    customSubject: z.string().trim(),
    fields: z.record(z.string(), z.string()),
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

    for (const field of templates[values.template]?.fields ?? []) {
      const value = values.fields[field.key]?.trim() ?? "";
      const limit = Number(field.maxCharacters);
      let message: string | undefined;
      if (!value) {
        if (field.required) message = "This field is required.";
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
        ctx.addIssue({ code: "custom", path: ["fields", field.key], message });
    }
  });

export type ComposeFormData = z.infer<typeof composeSchema>;
