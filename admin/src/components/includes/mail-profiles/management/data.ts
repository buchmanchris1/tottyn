import type { ManagementRow, ManagementTab, ProfileField } from "./types";
import type { TemplateFormData } from "./modals/template/schema";
import type { SubjectFormData } from "./modals/subject/schema";

export const profileFields = [
  { name: "template", label: "Template", tab: "templates" },
  { name: "senderName", label: "Sender Name", tab: "sender-names" },
  { name: "subject", label: "Subject", tab: "subjects" },
] as const;

export type ProfileForm = { name: string } & Record<(typeof profileFields)[number]["name"], string>;
export type MailProfileData = {
  profiles: (ProfileForm & { id: string })[];
  templates: (TemplateFormData & { id: string })[];
  subjects: (SubjectFormData & { id: string })[];
  "sender-names": ManagementRow[];
};

export const managementTabs = [
  { id: "profiles", label: "Mail Profiles", nameHeader: "Profile Name", detailHeader: "Fields", addLabel: "Add Mail Profile" },
  { id: "templates", label: "Templates", nameHeader: "Template Name", detailHeader: "Fields", addLabel: "Add Template" },
  { id: "sender-names", label: "Sender Names", nameHeader: "Sender Name", addLabel: "Add Sender Name" },
  { id: "subjects", label: "Subjects", nameHeader: "Subject Name", detailHeader: "Subject", addLabel: "Add Subject" },
] as const;

export function managementTableData(data: MailProfileData, id: keyof MailProfileData): ManagementTab {
  const categories = {
    ...data,
    profiles: data.profiles.map((row) => ({ ...row, detail: profileFields.filter(({ name }) => row[name]).map(({ label }): ProfileField => label) })),
    templates: data.templates.map((row) => ({ ...row, detail: row.fields.length })),
    subjects: data.subjects.map((row) => ({ ...row, detail: row.subject })),
  };
  return { ...managementTabs.find((tab) => tab.id === id)!, rows: categories[id] };
}
