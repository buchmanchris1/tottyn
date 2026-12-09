"use client";

import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Spinner } from "@/components/ui/spinner";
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
import { profileFields, type MailProfileData, type ProfileForm } from "../../data";

const profileSchema = z.object({
  name: z.string().trim().min(1, "Enter a profile name.").max(160),
  template: z.string(),
  senderName: z.string(),
  subject: z.string(),
});

interface MailProfileDialogProps {
  profile?: ProfileForm;
  data: MailProfileData;
  onClose: () => void;
  onSave: (values: ProfileForm) => Promise<void>;
}

export default function MailProfileDialog({
  profile,
  data,
  onClose,
  onSave,
}: MailProfileDialogProps) {
  const defaultValues = profile ?? { name: "", template: "", senderName: "", subject: "" };
  const dropdowns = profileFields.map((field) => ({ ...field, options: data[field.tab] }));

  const {
    register,
    control,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    mode: "onChange",
    defaultValues,
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <FormDialogContent
        title={profile ? "Edit Mail Profile" : "Add Mail Profile"}
      >
        <form
          noValidate
          onSubmit={(event) => {
            const formElement = event.currentTarget;
            void handleSubmit(onSave, () => shakeInvalidForm(formElement))(event);
          }}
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
              <Field key={name} className={name === "subject" ? "sm:col-span-2" : undefined}>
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
                        { value: "", label: "None" },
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
                        <SelectItem value="">None</SelectItem>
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
                <Button type="button" variant="outline" disabled={isSubmitting}>
                  Close
                </Button>
              }
            />
            <Button type="submit" className="w-full sm:w-32" aria-label="Save" disabled={isSubmitting} aria-busy={isSubmitting}>
              {isSubmitting ? <Spinner /> : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
