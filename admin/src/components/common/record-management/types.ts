export interface SettingsRecord {
  id: string;
  name: string;
  email: string;
  provider: string;
  username: string;
  role: string;
  passwordConfigured?: boolean;
}

export interface SettingsField {
  name:
    | "name"
    | "email"
    | "provider"
    | "username"
    | "role"
    | "password"
    | "confirmPassword";
  label: string;
  type?: "email" | "password";
  options?: readonly string[];
}

export interface SettingsSection {
  title: string;
  item: string;
  fields: readonly SettingsField[];
  rows: SettingsRecord[];
}
