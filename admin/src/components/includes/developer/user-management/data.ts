import { emptyRecord } from "@/components/common/record-management/data";
import type {
  SettingsRecord,
  SettingsSection,
} from "@/components/common/record-management/types";

export const roles = ["Admin", "Developer", "Tester"] as const;

export function userSettings(rows: SettingsRecord[]): SettingsSection {
  return {
    title: "Users",
    item: "User",
    fields: [
      { name: "name", label: "Name" },
      { name: "username", label: "Username" },
      { name: "email", label: "Email", type: "email" },
      { name: "role", label: "Role", options: roles },
      { name: "password", label: "Password", type: "password" },
      { name: "confirmPassword", label: "Confirm Password", type: "password" },
    ],
    rows,
  };
}

export const initialUsers = [
  {
    ...emptyRecord,
    id: "user-example",
    name: "Alex Morgan",
    username: "alex",
    email: "alex@example.com",
    role: "Developer",
    passwordConfigured: true,
  },
];
