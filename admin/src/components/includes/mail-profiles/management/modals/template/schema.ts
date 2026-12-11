import { z } from "zod";

export const templateFieldTypes = [
  "Text",
  "Long text",
  "Email",
  "Number",
  "URL",
  "Date",
] as const;
export const fieldKeyPattern = /^[A-Za-z_][A-Za-z0-9_]*$/;

const templateFieldSchema = z.object({
  key: z
    .string()
    .trim()
    .regex(
      fieldKeyPattern,
      "Use letters, numbers, and underscores. Start with a letter or underscore.",
    ),
  label: z.string().trim().min(1, "Enter a label."),
  type: z.enum(templateFieldTypes),
  maxCharacters: z
    .string()
    .refine(
      (value) =>
        !value ||
        (/^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value))),
      "Enter a positive whole number.",
    ),
  required: z.boolean(),
});

export const templateSchema = z
  .object({
    name: z.string().trim().min(1, "Enter a template name."),
    fields: z.array(templateFieldSchema),
    body: z.string().trim().min(1, "Enter the email content."),
    bodyHtml: z.string().optional(),
  })
  .superRefine(({ fields, body }, context) => {
    const keys = new Set<string>();
    fields.forEach((field, index) => {
      if (keys.has(field.key)) {
        context.addIssue({
          code: "custom",
          path: ["fields", index, "key"],
          message: "Use a unique field key.",
        });
      }
      keys.add(field.key);
    });

    const unknown = [
      ...body.matchAll(/\{\{\s*([A-Za-z_][A-Za-z0-9_]*)\s*\}\}/g),
    ]
      .map((match) => match[1])
      .find((key) => !keys.has(key));
    if (unknown) {
      context.addIssue({
        code: "custom",
        path: ["body"],
        message: `Define the field {{${unknown}}} before using it.`,
      });
    }
  });

export type TemplateFormData = z.infer<typeof templateSchema>;
export type TemplateFieldData = TemplateFormData["fields"][number];
