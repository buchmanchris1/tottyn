import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { TemplateFieldData } from "@/components/includes/mail-profiles/management/modals/template/schema";
import type { FieldError as FormError, UseFormRegister } from "react-hook-form";
import type { ComposeFormData } from "./schema";

interface TemplateInputProps {
  field: TemplateFieldData;
  register: UseFormRegister<ComposeFormData>;
  error?: FormError;
}

const inputTypes = {
  Text: "text",
  "Long text": "text",
  Email: "email",
  Number: "number",
  URL: "url",
  Date: "date",
} as const;

export default function TemplateInput({
  field,
  register,
  error,
}: TemplateInputProps) {
  const id = `compose-template-${field.key}`;
  const props = {
    ...register(`fields.${field.key}`),
    id,
    required: field.required,
    "aria-invalid": Boolean(error),
  };

  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>
        {field.label}
        {field.required && <span className="text-red-500"> *</span>}
      </FieldLabel>
      {field.type === "Long text" ? (
        <Textarea {...props} />
      ) : (
        <Input {...props} type={inputTypes[field.type]} />
      )}
      <FieldError errors={[error]} />
    </Field>
  );
}
