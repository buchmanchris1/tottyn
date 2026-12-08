import { managementTabs } from "@/components/includes/mail-profiles/management/data";
import type {
  ManagementRow,
  ProfileField,
} from "@/components/includes/mail-profiles/management/types";

export const otherOption = "__other__";

export const composeSettings = [
  {
    name: "template",
    label: "Template",
    profileField: "Template",
    tab: "templates",
  },
  {
    name: "senderName",
    label: "From Name",
    profileField: "Sender Name",
    tab: "sender-names",
    custom: "customName",
  },
  {
    name: "senderEmail",
    label: "From Email",
    profileField: "Sender Email",
    tab: "sender-emails",
  },
  {
    name: "subject",
    label: "Subject",
    profileField: "Subject",
    tab: "subjects",
    custom: "customSubject",
  },
  {
    name: "replyTo",
    label: "Reply-To Address",
    profileField: "Reply-To Address",
    tab: "reply-to",
  },
] as const satisfies readonly {
  name: string;
  label: string;
  profileField: ProfileField;
  tab: string;
  custom?: string;
}[];

export function getOptions(tab: string) {
  return managementTabs.find((entry) => entry.id === tab)?.rows ?? [];
}

export function getProfileValue(
  profile: ManagementRow | undefined,
  field: ProfileField,
  tab: string,
) {
  return Array.isArray(profile?.detail) && profile.detail.includes(field)
    ? (getOptions(tab)[0]?.id ?? "")
    : "";
}
