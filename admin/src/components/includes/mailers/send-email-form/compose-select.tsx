import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Controller, type Control } from "react-hook-form";
import type { ComposeFormData } from "./schema";

interface ComposeSelectProps {
  control: Control<ComposeFormData>;
  className?: string;
  name:
    | "profile"
    | "template"
    | "senderName"
    | "subject";
  label: string;
  options: { id: string; name: string }[];
  optional?: boolean;
  onChange?: (value: string) => void;
}

export default function ComposeSelect({
  control,
  className,
  name,
  label,
  options,
  optional,
  onChange,
}: ComposeSelectProps) {
  return (
    <Controller
      name={name}
      control={control}
      render={({ field, fieldState }) => (
        <Field className={className} data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={`compose-${name}`}>
            {label}
            {!optional && <span className="text-red-500"> *</span>}
          </FieldLabel>
          <Select
            items={options.map(({ id, name }) => ({ value: id, label: name }))}
            value={field.value || null}
            onValueChange={(value) => {
              field.onChange(value ?? "");
              onChange?.(value ?? "");
            }}
          >
            <SelectTrigger
              id={`compose-${name}`}
              ref={field.ref}
              aria-invalid={fieldState.invalid}
              aria-required={!optional}
            >
              <SelectValue placeholder={`Select ${label.toLowerCase()}`} />
            </SelectTrigger>
            <SelectContent
              className={optional ? "data-closed:animate-none" : undefined}
            >
              {optional && <SelectItem value="">None</SelectItem>}
              {!options.length && <SelectItem value="__empty__" disabled>No saved options</SelectItem>}
              {options.map(({ id, name }) => (
                <SelectItem key={id} value={id}>
                  {name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldError errors={[fieldState.error]} />
        </Field>
      )}
    />
  );
}
