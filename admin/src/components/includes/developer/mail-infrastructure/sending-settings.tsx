"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import toast from "react-hot-toast";
import { IoSave } from "react-icons/io5";
import { z } from "zod";

import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const positiveInteger = z
  .string()
  .trim()
  .refine(
    (value) =>
      /^\d+$/.test(value) &&
      Number.isSafeInteger(Number(value)) &&
      Number(value) > 0,
  );

const sendingLimit = z
  .string()
  .refine(
    (value) => positiveInteger.safeParse(value).success,
    "Enter a positive whole number.",
  );

const cooldownIntervals = z
  .string()
  .refine(
    (value) =>
      value
        .split(",")
        .every((interval) => positiveInteger.safeParse(interval).success),
    "Enter positive whole seconds separated by commas, such as 30, 60, 90.",
  );

interface SendingSettingCardProps {
  title: string;
  label: string;
  initialValue: string;
  schema: z.ZodString;
  saveLabel: string;
  successMessage: string;
  inputMode?: "numeric";
}

function SendingSettingCard({
  title,
  label,
  initialValue,
  schema,
  saveLabel,
  successMessage,
  inputMode,
}: SendingSettingCardProps) {
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { defaultValues, errors, isValid },
  } = useForm({
    resolver: zodResolver(z.object({ value: schema })),
    defaultValues: { value: initialValue },
    mode: "onChange",
  });
  const value = useWatch({ control, name: "value" });
  const normalized = value
    .split(",")
    .map((entry) => String(Number(entry)))
    .join(", ");
  const hasChanged = normalized !== defaultValues?.value;

  return (
    <ComponentCard title={title} variant="seamless">
      <form
        className="space-y-6"
        noValidate
        onSubmit={handleSubmit(() => {
          if (!hasChanged) return;
          reset({ value: normalized });
          toast.success(successMessage);
        })}
      >
        <Field data-invalid={Boolean(errors.value)}>
          <FieldLabel>{label}</FieldLabel>
          <Input
            {...register("value")}
            inputMode={inputMode}
            aria-invalid={errors.value ? true : undefined}
          />
          <FieldError errors={[errors.value]} />
        </Field>
        <div className="flex justify-end">
          <Button
            type="submit"
            variant="outline"
            size="lg"
            disabled={!hasChanged || !isValid}
          >
            <IoSave aria-hidden />
            {saveLabel}
          </Button>
        </div>
      </form>
    </ComponentCard>
  );
}

export default function SendingSettings() {
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <SendingSettingCard
        title="Mailbox Sending Limit"
        label="Sending Limit"
        initialValue="500"
        schema={sendingLimit}
        inputMode="numeric"
        saveLabel="Save Limit"
        successMessage="Mailbox sending limit saved."
      />
      <SendingSettingCard
        title="Cooldown Intervals"
        label="Intervals (seconds)"
        initialValue="30, 60, 90"
        schema={cooldownIntervals}
        saveLabel="Save Intervals"
        successMessage="Cooldown intervals saved."
      />
    </div>
  );
}
