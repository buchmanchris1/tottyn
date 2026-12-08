import type { ManagementRow, ManagementTab, ProfileField } from "./types";

const profileFields: readonly ProfileField[] = [
  "Template",
  "Sender Name",
  "Sender Email",
  "Subject",
  "Reply-To Address",
];

function namedRows(names: string[]): ManagementRow[] {
  return names.map((name) => ({ id: name, name }));
}

const profileNames = [
  "Customer Welcome",
  "Partnership Follow-up",
  "Account Onboarding",
  "Event Invitation",
  "Renewal Reminder",
  "Product Update",
  "Customer Check-in",
  "Feedback Request",
  "Meeting Recap",
  "Service Announcement",
  "Trial Follow-up",
  "Thank You",
];

export const managementTabs: ManagementTab[] = [
  {
    id: "profiles",
    label: "Mail Profiles",
    nameHeader: "Profile Name",
    detailHeader: "Fields",
    addLabel: "Add Mail Profile",
    rows: namedRows(profileNames).map((row, index) => ({
      ...row,
      detail: index % 2 === 0 ? profileFields : profileFields.slice(0, -1),
    })),
  },
  {
    id: "templates",
    label: "Templates",
    nameHeader: "Template Name",
    detailHeader: "Fields",
    addLabel: "Add Template",
    rows: [
      { id: "welcome", name: "Welcome Message", detail: 4 },
      { id: "follow-up", name: "Partnership Follow-up", detail: 3 },
    ],
  },
  {
    id: "sender-names",
    label: "Sender Names",
    nameHeader: "Sender Name",
    addLabel: "Add Sender Name",
    rows: namedRows(["Alex Morgan", "Customer Success"]),
  },
  {
    id: "sender-emails",
    label: "Sender Emails",
    nameHeader: "Sender Email",
    rows: namedRows(["hello@example.com", "partners@example.com"]),
  },
  {
    id: "subjects",
    label: "Subjects",
    nameHeader: "Subject Name",
    detailHeader: "Subject",
    addLabel: "Add Subject",
    rows: [
      { id: "welcome", name: "Welcome", detail: "Welcome aboard, {{name}}" },
      {
        id: "follow-up",
        name: "Follow-up",
        detail: "Following up on our conversation",
      },
    ],
  },
  {
    id: "reply-to",
    label: "Reply-To Addresses",
    nameHeader: "Reply-To Email",
    addLabel: "Add Reply-To Address",
    rows: namedRows(["support@example.com", "team@example.com"]),
  },
];
