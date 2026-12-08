export interface Lead {
  serialNumber: string;
  correspondentName: string;
  correspondentEmail: string;
  correspondentPhone: string | null;
  correspondentAddress: string;
  emailProvider: "gmail" | "outlook" | "hotmail" | "yahoo" | "icloud" | "aol" | "proton" | "isp_email" | "custom_domain" | "other";
}
