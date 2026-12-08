import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { IoTrash as TrashIcon } from "react-icons/io5";
import { Controller, useWatch, type UseFormReturn } from "react-hook-form";
import {
  allowsCustomOption,
  getOptions,
  otherOption,
  type Campaign,
} from "../data";

interface AllocationRowProps {
  category: Campaign["allocations"][number]["category"];
  label: string;
  index: number;
  form: UseFormReturn<Campaign>;
  multiple: boolean;
  remainingCount: number;
  remainderTaken: boolean;
  onRemove?: () => void;
}

export default function AllocationRow({
  category,
  label,
  index,
  form,
  multiple,
  remainingCount,
  remainderTaken,
  onRemove,
}: AllocationRowProps) {
  const {
    control,
    register,
    formState: { errors },
  } = form;
  const path = `allocations.${index}` as const;
  const option = useWatch({ control, name: `${path}.option` });
  const useRemaining = useWatch({ control, name: `${path}.remaining` });
  const error = errors.allocations?.[index];
  const options = getOptions(category);
  const allowCustom = allowsCustomOption(category);
  const choices = allowCustom
    ? [...options, { id: otherOption, name: "Other" }]
    : options;
  const optionId = `bulk-option-${index}`;
  const countId = `bulk-count-${index}`;
  const customId = `bulk-custom-${index}`;

  return (
    <div
      className={
        multiple
          ? "grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:grid-cols-[minmax(0,1fr)_7rem_2.25rem] dark:border-gray-700 dark:bg-white/5"
          : undefined
      }
    >
      <Field
        className={multiple ? "col-span-2 sm:col-span-1" : undefined}
        data-invalid={Boolean(error?.option)}
      >
        <FieldLabel htmlFor={optionId}>
          {label} <span className="text-red-500">*</span>
        </FieldLabel>
        <Controller
          control={control}
          name={`${path}.option`}
          render={({ field }) => (
            <Select
              items={choices.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              value={field.value || null}
              onValueChange={(value) => field.onChange(value ?? "")}
            >
              <SelectTrigger
                id={optionId}
                ref={field.ref}
                aria-required="true"
                aria-invalid={Boolean(error?.option)}
              >
                <SelectValue placeholder="Choose an option" />
              </SelectTrigger>
              <SelectContent>
                {choices.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
        <FieldError errors={[error?.option]} />
        {allowCustom && option === otherOption && (
          <>
            <FieldLabel htmlFor={customId}>
              Custom {label} <span className="text-red-500">*</span>
            </FieldLabel>
            <Input
              id={customId}
              {...register(`${path}.custom`)}
              aria-invalid={Boolean(error?.custom)}
            />
            <FieldError errors={[error?.custom]} />
          </>
        )}
      </Field>
      {multiple && (
        <Field data-invalid={Boolean(error?.count)}>
          <FieldLabel htmlFor={countId}>Emails</FieldLabel>
          {useRemaining ? (
            <Input id={countId} value={remainingCount} readOnly />
          ) : (
            <Input
              id={countId}
              type="number"
              min={1}
              {...register(`${path}.count`, { valueAsNumber: true })}
              aria-invalid={Boolean(error?.count)}
            />
          )}
          {!useRemaining && <FieldError errors={[error?.count]} />}
          <Controller
            control={control}
            name={`${path}.remaining`}
            render={({ field }) => (
              <FieldLabel className="flex items-center gap-2 whitespace-nowrap">
                <Checkbox
                  checked={field.value}
                  onCheckedChange={(checked) => {
                    field.onChange(checked);
                    form.clearErrors();
                  }}
                  disabled={remainderTaken}
                />
                Use Remaining
              </FieldLabel>
            )}
          />
        </Field>
      )}
      {multiple && (
        <Button
          type="button"
          variant="iconOnly"
          size="icon"
          className="mt-7"
          onClick={onRemove}
          disabled={!onRemove}
          aria-label={`Remove ${label} allocation`}
        >
          <TrashIcon
            aria-hidden
            className="size-7 text-red-600 dark:text-red-400"
          />
        </Button>
      )}
    </div>
  );
}
