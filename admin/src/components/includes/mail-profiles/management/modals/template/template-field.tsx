import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IoTrash as TrashBinIcon } from "react-icons/io5";
import { useId } from "react";
import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import { templateFieldTypes, type TemplateFormData } from "./schema";

interface TemplateFieldProps {
  index: number;
  register: UseFormRegister<TemplateFormData>;
  control: Control<TemplateFormData>;
  errors: FieldErrors<TemplateFormData>["fields"];
  onRemove: () => void;
}

export default function TemplateField({
  index,
  register,
  control,
  errors,
  onRemove,
}: TemplateFieldProps) {
  const requiredId = useId();
  const error = errors?.[index];

  return (
    <Card size="sm" className="gap-3 bg-gray-50 dark:bg-gray-900">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-gray-800 dark:text-white/90">
          Field {index + 1}
        </h4>
        <Button
          type="button"
          variant="outline"
          size="icon-xs"
          onClick={onRemove}
          aria-label={`Delete field ${index + 1}`}
        >
          <TrashBinIcon size={20} className="size-4" />
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(error?.key)}>
          <FieldLabel className="mb-1.5 block">
            Field Key <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register(`fields.${index}.key`)}
            placeholder="e.g. firstName"
            required
            aria-invalid={Boolean(error?.key)}
          />
          <FieldError errors={[error?.key]} />
        </Field>
        <Field data-invalid={Boolean(error?.label)}>
          <FieldLabel className="mb-1.5 block">
            Label <span className="text-red-500">*</span>
          </FieldLabel>
          <Input
            {...register(`fields.${index}.label`)}
            placeholder="e.g. First name"
            required
            aria-invalid={Boolean(error?.label)}
          />
          <FieldError errors={[error?.label]} />
        </Field>
        <Field>
          <FieldLabel className="mb-1.5 block">Type</FieldLabel>
          <Controller
            name={`fields.${index}.type`}
            control={control}
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(value) => {
                  if (value) field.onChange(value);
                }}
              >
                <SelectTrigger aria-label="Field type">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {templateFieldTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field data-invalid={Boolean(error?.maxCharacters)}>
          <FieldLabel className="mb-1.5 block">Max Characters</FieldLabel>
          <Input
            {...register(`fields.${index}.maxCharacters`)}
            type="number"
            min={1}
            step={1}
            placeholder="No limit"
            aria-invalid={Boolean(error?.maxCharacters)}
          />
          <FieldError errors={[error?.maxCharacters]} />
        </Field>
      </div>
      <Controller
        name={`fields.${index}.required`}
        control={control}
        render={({ field }) => (
          <Field orientation="horizontal" className="items-center gap-2">
            <Checkbox
              id={requiredId}
              checked={field.value}
              onCheckedChange={field.onChange}
            />
            <FieldLabel htmlFor={requiredId}>Required</FieldLabel>
          </Field>
        )}
      />
    </Card>
  );
}
