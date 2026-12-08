import type { FieldErrors, UseFormRegister } from "react-hook-form";

import type { PersonalInfoFormData } from "./schema";

export interface PersonalDetailsFieldsProps {
  register: UseFormRegister<PersonalInfoFormData>;
  errors: FieldErrors<PersonalInfoFormData>;
}
