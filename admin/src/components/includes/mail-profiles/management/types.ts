export type ProfileField =
  "Template" | "Sender Name" | "Sender Email" | "Subject" | "Reply-To Address";

export interface ManagementRow {
  id: string;
  name: string;
  detail?: number | string | readonly ProfileField[];
}

export interface ManagementTab {
  id: string;
  label: string;
  nameHeader: string;
  detailHeader?: string;
  addLabel?: string;
  rows: ManagementRow[];
}
