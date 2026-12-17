export interface Lead {
  serialNumber: string;
  correspondentName: string;
  correspondentEmail: string;
  correspondentEmails?: string[];
  correspondentPhone: string | null;
  correspondentAddress: string;
  emailProvider: "gmail" | "outlook" | "hotmail" | "yahoo" | "icloud" | "aol" | "proton" | "isp_email" | "custom_domain" | "other";
  emailProviders?: Lead["emailProvider"][];
  serverEligibility?: Record<string, "eligible" | "unauthorized" | "suppressed">;
  source?: "excel_upload" | string;
}
