import {
  getOptions,
  otherOption,
} from "@/components/includes/mailers/send-email-form/data";
import { z } from "zod";

export { getOptions, otherOption };

export const availableLeads = 3;
export const quota = { sent: 187, limit: 500 };

export const categories = [
  { id: "profiles", label: "Profile" },
  { id: "templates", label: "Template" },
  { id: "sender-names", label: "Sender Name" },
  { id: "subjects", label: "Subject" },
  { id: "reply-to", label: "Reply-To Address" },
] as const;

export function allowsCustomOption(
  category: (typeof categories)[number]["id"],
) {
  return category !== "profiles" && category !== "templates";
}

export const campaignSchema = z
  .object({
    mode: z.enum(["existing", "live"]),
    scope: z.enum(["pool", "custom"]),
    emailCount: z.string(),
    allocations: z.array(
      z.object({
        category: z.enum([
          "profiles",
          "templates",
          "sender-names",
          "subjects",
          "reply-to",
        ]),
        option: z.string().min(1, "Choose an option."),
        custom: z.string().trim(),
        remaining: z.boolean(),
        count: z.number().or(z.nan()),
      }),
    ),
  })
  .superRefine(({ mode, scope, emailCount, allocations }, ctx) => {
    const total = scope === "custom" ? Number(emailCount) : availableLeads;
    const validTotal =
      Number.isSafeInteger(total) && total >= 1 && total <= availableLeads;
    if (scope === "custom" && !validTotal) {
      ctx.addIssue({
        code: "custom",
        path: ["emailCount"],
        message: availableLeads
          ? `Enter a whole number from 1 to ${availableLeads}.`
          : "There are no leads in the pool.",
      });
    }
    for (const { id, label } of categories) {
      const group = allocations.filter((row) => row.category === id);
      const fixed = getFixedCount(group);
      const remainingRows = group.filter((row) => row.remaining).length;
      if (!group.length || (mode === "live" && group.length !== 1)) {
        ctx.addIssue({
          code: "custom",
          path: ["root", id],
          message: `Choose ${mode === "live" ? "one" : "at least one"} ${label.toLowerCase()}.`,
        });
      }
      if (
        mode === "existing" &&
        validTotal &&
        group.length &&
        (remainingRows > 1 ||
          fixed > total ||
          (remainingRows === 0 && fixed !== total))
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["root", id],
          message: `${label} must allocate ${total} emails. Use Remaining on at most one row.`,
        });
      }
    }
    allocations.forEach((row, index) => {
      if (
        mode === "existing" &&
        !row.remaining &&
        (!Number.isSafeInteger(row.count) || row.count < 1)
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["allocations", index, "count"],
          message: "Enter a positive whole number.",
        });
      }
      if (row.option !== otherOption) return;
      if (!allowsCustomOption(row.category)) {
        ctx.addIssue({
          code: "custom",
          path: ["allocations", index, "option"],
          message: "Choose a saved option.",
        });
        return;
      }
      const email = row.category === "reply-to";
      if (!row.custom || (email && !z.email().safeParse(row.custom).success)) {
        ctx.addIssue({
          code: "custom",
          path: ["allocations", index, "custom"],
          message: email
            ? "Enter a valid email address."
            : "Enter a custom value.",
        });
      }
    });
  });

export type Campaign = z.infer<typeof campaignSchema>;

export function getFixedCount(rows: Campaign["allocations"]) {
  return rows.reduce(
    (sum, row) => (row.remaining ? sum : sum + (row.count || 0)),
    0,
  );
}
