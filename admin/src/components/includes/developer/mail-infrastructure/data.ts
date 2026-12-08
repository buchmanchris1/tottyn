import { emptyRecord } from "@/components/common/record-management/data";
import type { SettingsSection } from "@/components/common/record-management/types";
export const smtpSettings: SettingsSection = {
  title: "SMTP Accounts",
  item: "SMTP Account",
  fields: [
    { name: "provider", label: "Provider" },
    { name: "name", label: "Name" },
    { name: "email", label: "Email", type: "email" },
    { name: "password", label: "SMTP Password", type: "password" },
  ],
  rows: [
    {
      ...emptyRecord,
      id: "smtp-example",
      name: "Mailbox 01",
      provider: "Zoho Mail",
      email: "tmnotice@tsdr-uspatenttrademarkoffice.com",
      passwordConfigured: true,
    },
  ],
};
