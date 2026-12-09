export type ProfileField =
  "Template" | "Sender Name" | "Subject";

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
