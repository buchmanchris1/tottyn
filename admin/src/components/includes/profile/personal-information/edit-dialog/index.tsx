"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { AuthRequestError, authRequest } from "@/utils/auth-client";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
import { useRef, useState } from "react";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { useForm } from "react-hook-form";
import { PersonalInfo } from "../types";
import PersonalDetailsFields from "./personal-details-fields";
import type { PersonalInfoFormData } from "./schema";

interface EditPersonalInfoDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: PersonalInfo;
  onSave: (data: PersonalInfo) => void;
}

export default function EditPersonalInfoDialog({
  isOpen,
  onOpenChange,
  initialData,
  onSave,
}: EditPersonalInfoDialogProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState("");
  const {
    register,
    setError,
    clearErrors,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PersonalInfoFormData>({
    values: {
      firstName: initialData.firstName,
      lastName: initialData.lastName,
      username: initialData.username,
      email: initialData.email,
    },
  });

  const onSubmit = async (formData: PersonalInfoFormData) => {
    try {
      onSave(await authRequest<PersonalInfo>("profile", "PATCH", formData));
      onOpenChange(false);
    } catch (error) {
      if (error instanceof AuthRequestError && error.fields.length) {
        const inputs = Array.from(formRef.current?.querySelectorAll("input") ?? []);
        const rejectedInputs = inputs.filter(({ name }) => error.fields.includes(name));
        for (const { name } of rejectedInputs) {
          setError(name as keyof PersonalInfoFormData, { type: "server", message: error.message });
        }
        shakeInvalidInputs(rejectedInputs);
        setFormError("");
      } else {
        setFormError((error as Error).message);
      }
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) clearErrors();
      onOpenChange(open);
    }}>
      <FormDialogContent title="Edit Personal Information">
        <form
          ref={formRef}
          onChange={({ target }) => {
            if (target instanceof HTMLInputElement) {
              clearErrors(target.name as keyof PersonalInfoFormData);
              setFormError("");
            }
          }}
          onSubmit={handleSubmit(onSubmit)}
          className="mt-4 space-y-6"
          noValidate
        >
          <PersonalDetailsFields register={register} errors={errors} />
          {formError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{formError}</p>}

          <DialogFooter variant="form">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
            <Button type="submit" disabled={isSubmitting} aria-busy={isSubmitting} aria-label={isSubmitting ? "Saving changes" : undefined} className="relative">
              <span className={isSubmitting ? "invisible" : undefined}>Save Changes</span>
              {isSubmitting && <Spinner className="absolute" aria-hidden="true" />}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
