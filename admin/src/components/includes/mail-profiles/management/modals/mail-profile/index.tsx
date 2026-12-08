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
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { managementTabs } from "../../data";
import type { ManagementRow, ProfileField } from "../../types";

const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter a profile name."),
  template: z.string(),
  senderName: z.string(),
  senderEmail: z.string(),
  subject: z.string(),
  replyTo: z.string(),
});

type ProfileForm = z.infer<typeof profileSchema>;

const settings = [
  { name: "template", label: "Template", tab: "templates" },
  { name: "senderName", label: "Sender Name", tab: "sender-names" },
  { name: "senderEmail", label: "Sender Email", tab: "sender-emails" },
  { name: "subject", label: "Subject", tab: "subjects" },
  { name: "replyTo", label: "Reply-To Address", tab: "reply-to" },
] as const satisfies readonly {
  name: Exclude<keyof ProfileForm, "name">;
  label: ProfileField;
  tab: string;
}[];

const dropdowns = settings.map((setting) => ({
  ...setting,
  options: managementTabs.find((tab) => tab.id === setting.tab)?.rows ?? [],
}));

interface MailProfileDialogProps {
  profile?: ManagementRow;
  onClose: () => void;
}

export default function MailProfileDialog({
  profile,
  onClose,
}: MailProfileDialogProps) {
  const defaultValues: ProfileForm = {
    name: profile?.name ?? "",
    template: "",
    senderName: "",
    senderEmail: "",
    subject: "",
    replyTo: "",
  };
  const configuredFields = Array.isArray(profile?.detail) ? profile.detail : [];

  for (const { name, label, options } of dropdowns) {
    if (configuredFields.includes(label))
      defaultValues[name] = options[0]?.id ?? "";
  }

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    mode: "onChange",
    defaultValues,
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent
        title={profile ? "Edit Mail Profile" : "Add Mail Profile"}
      >
        <form
          noValidate
          onSubmit={handleSubmit(() => onClose())}
          className="mt-4 space-y-6"
        >
          <Field data-invalid={Boolean(errors.name)}>
            <FieldLabel className="mb-1.5 block">
              Profile Name <span className="text-red-500">*</span>
            </FieldLabel>
            <Input
              {...register("name")}
              placeholder="e.g. Customer Welcome"
              required
              aria-invalid={Boolean(errors.name)}
            />
            <FieldError errors={[errors.name]} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            {dropdowns.map(({ name, label, options }) => (
              <Field key={name}>
                <FieldLabel
                  id={`mail-profile-${name}-label`}
                  className="mb-1.5 block"
                >
                  {label}
                </FieldLabel>
                <Controller
                  control={control}
                  name={name}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(value) => field.onChange(value ?? "")}
                      items={[
                        { value: "", label: "Undefined" },
                        ...options.map((option) => ({
                          value: option.id,
                          label: option.name,
                        })),
                      ]}
                    >
                      <SelectTrigger
                        ref={field.ref}
                        onBlur={field.onBlur}
                        aria-labelledby={`mail-profile-${name}-label`}
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="">Undefined</SelectItem>
                        {options.map((option) => (
                          <SelectItem key={option.id} value={option.id}>
                            {option.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>
            ))}
          </div>

          <DialogFooter variant="form">
            <DialogClose
              render={
                <Button type="button" variant="outline">
                  Close
                </Button>
              }
            />
            <Button type="submit" disabled={!isValid}>
              {profile ? "Save Changes" : "Add Mail Profile"}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
