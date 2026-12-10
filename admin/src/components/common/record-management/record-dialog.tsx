"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useRef, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Spinner } from "@/components/ui/spinner";
import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import { emptyRecord } from "./data";
import type { SettingsRecord, SettingsSection } from "./types";

interface RecordDialogProps {
  section: SettingsSection;
  record?: SettingsRecord;
  onClose: () => void;
  onSave: (record: SettingsRecord, credentials: { password: string; confirmPassword: string }) => Promise<void>;
}

const recordSchema = z.object({
  name: z.string(),
  email: z.string(),
  provider: z.string(),
  username: z.string(),
  role: z.string(),
  password: z.string(),
  confirmPassword: z.string(),
});

export default function RecordDialog({
  section,
  record,
  onClose,
  onSave,
}: RecordDialogProps) {
  const formId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [saving, setSaving] = useState(false);
  const schema = recordSchema.superRefine((values, context) => {
    for (const { name, label, type, options } of section.fields) {
      if (name === "confirmPassword") {
        if (values.password !== values.confirmPassword) {
          context.addIssue({
            code: "custom",
            path: [name],
            message: values.confirmPassword
              ? "Passwords must match."
              : "Confirm your password.",
          });
        } else if (!values.confirmPassword && !record?.passwordConfigured) {
          context.addIssue({
            code: "custom",
            path: [name],
            message: "Confirm your password.",
          });
        }
        continue;
      }
      const value = values[name].trim();
      if (!value && !(name === "password" && record?.passwordConfigured)) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: `${label} is required.`,
        });
      } else if (
        type === "email" &&
        value &&
        !z.email().safeParse(value).success
      ) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: "Enter a valid email address.",
        });
      } else if (options && !options.includes(value)) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: "Select an available role.",
        });
      }
      if (name === "password" && value && value.length < 15) {
        context.addIssue({ code: "custom", path: [name], message: "Use at least 15 characters." });
      }
      if (
        value &&
        name === "username" &&
        section.rows.some(
          (row) =>
            row.id !== record?.id &&
            row[name].toLowerCase() === value.toLowerCase(),
        )
      ) {
        context.addIssue({
          code: "custom",
          path: [name],
          message: `${label} is already in use.`,
        });
      }
    }
  });
  const {
    control,
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      ...emptyRecord,
      ...record,
      password: "",
      confirmPassword: "",
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent title={`${record ? "Edit" : "Add"} ${section.item}`}>
        <form
          ref={formRef}
          noValidate
          className="mt-4 space-y-6"
          onSubmit={handleSubmit(
            async ({ password, confirmPassword, name, email, provider, username, role }) => {
              setSaving(true);
              try {
                await onSave({
                  id: record?.id ?? crypto.randomUUID(),
                  name: name.trim(),
                  email: email.trim(),
                  provider: provider.trim(),
                  username: username.trim(),
                  role: role.trim(),
                  passwordConfigured: Boolean(
                    password.trim() || record?.passwordConfigured,
                  ),
                }, { password, confirmPassword });
              } finally {
                setSaving(false);
              }
            },
            () => {
              if (formRef.current) shakeInvalidForm(formRef.current);
            },
          )}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            {section.fields.map(({ name, label, type, options }) => {
              const id = `${formId}-${name}`;
              const optional =
                type === "password" && record?.passwordConfigured;
              return (
                <Field key={name} data-invalid={Boolean(errors[name])}>
                  <FieldLabel
                    id={`${id}-label`}
                    htmlFor={id}
                    className="mb-1.5 block"
                  >
                    {label}{" "}
                    {!optional && <span className="text-red-500">*</span>}
                  </FieldLabel>
                  {options ? (
                    <Controller
                      control={control}
                      name={name}
                      render={({ field }) => (
                        <Select
                          value={field.value}
                          onValueChange={(value) => field.onChange(value ?? "")}
                        >
                          <SelectTrigger
                            id={id}
                            ref={field.ref}
                            onBlur={field.onBlur}
                            aria-labelledby={`${id}-label`}
                            aria-invalid={Boolean(errors[name])}
                          >
                            <SelectValue placeholder="Select a role" />
                          </SelectTrigger>
                          <SelectContent>
                            {options.map((option) => (
                              <SelectItem key={option} value={option}>
                                {option}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                  ) : (
                    <Input
                      id={id}
                      {...register(name)}
                      type={type ?? "text"}
                      required={!optional}
                      aria-invalid={Boolean(errors[name])}
                      autoComplete={
                        type === "password" ? "new-password" : undefined
                      }
                      placeholder={
                        optional && name === "password"
                          ? "Leave blank to keep current password"
                          : undefined
                      }
                    />
                  )}
                  <FieldError errors={[errors[name]]} />
                </Field>
              );
            })}
          </div>
          <DialogFooter variant="form">
            <DialogClose
              render={
                <Button type="button" variant="outline">
                  Close
                </Button>
              }
            />
            <Button
              type="submit"
              className="relative h-10 w-40"
              disabled={saving}
              aria-busy={saving}
            >
              <span className={saving ? "invisible" : undefined}>
                {record ? "Save Changes" : `Add ${section.item}`}
              </span>
              {saving && <Spinner className="absolute" aria-hidden="true" />}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
