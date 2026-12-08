import type { PersonalInfo } from "../types";

export type PersonalInfoFormData = Pick<
  PersonalInfo,
  "firstName" | "lastName" | "username" | "email"
>;
