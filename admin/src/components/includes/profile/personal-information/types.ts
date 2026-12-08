export interface PersonalInfo {
  id: string;
  username: string;
  role: "Admin" | "Developer" | "Tester";
  firstName: string;
  lastName: string;
  email: string;
}

export interface InfoFieldProps {
  label: string;
  value: string;
  className?: string;
}
