"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { AuthRequestError, authRequest, finishSignOut } from "@/utils/auth-client";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { changePasswordSchema } from "./schema";
import type { ChangePasswordFormData, ChangePasswordModalProps } from "./types";

export default function ChangePasswordModal({
  isOpen,
  onOpenChange,
}: ChangePasswordModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [formError, setFormError] = useState("");
  const {
    register,
    setError,
    clearErrors,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormData>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
    mode: "onTouched",
  });

  useEffect(() => {
    if (isOpen) {
      reset({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      });
    }
  }, [isOpen, reset]);

  const onSubmit = async (data: ChangePasswordFormData) => {
    try {
      await authRequest("password", "POST", data);
      finishSignOut();
    } catch (error) {
      if (error instanceof AuthRequestError && error.status === 400) {
        const fields = error.message === "Current password is incorrect."
          ? (["currentPassword"] as const)
          : (["currentPassword", "newPassword", "confirmPassword"] as const);
        for (const field of fields) setError(field, { type: "server", message: error.message });
        shakeInvalidInputs(Array.from(formRef.current?.querySelectorAll("input") ?? [])
          .filter(({ name }) => fields.some((field) => field === name)));
        setFormError("");
      } else {
        setFormError((error as Error).message);
      }
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <FormDialogContent title="Change Password">
        <form
          ref={formRef}
          onChange={({ target }) => {
            if (target instanceof HTMLInputElement) {
              const field = target.name as keyof ChangePasswordFormData;
              if (errors[field]?.type === "server") clearErrors(field);
              setFormError("");
            }
          }}
          onSubmit={(event) => void handleSubmit(onSubmit, (invalidFields) => {
            shakeInvalidInputs(Array.from(formRef.current?.querySelectorAll("input") ?? [])
              .filter(({ name }) => name in invalidFields));
          })(event)}
          className="mt-4 space-y-6"
          noValidate
        >
          <Field
            data-invalid={Boolean(errors.currentPassword)}
            className="gap-1.5"
          >
            <FieldLabel>Current Password</FieldLabel>
            <Input
              type="password"
              {...register("currentPassword")}
              autoComplete="current-password"
              placeholder="Enter current password"
              aria-invalid={errors.currentPassword ? "true" : undefined}
            />
            <FieldError errors={[errors.currentPassword]} />
          </Field>
          {formError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{formError}</p>}

          <Field data-invalid={Boolean(errors.newPassword)} className="gap-1.5">
            <FieldLabel>New Password</FieldLabel>
            <Input
              type="password"
              {...register("newPassword")}
              autoComplete="new-password"
              placeholder="Enter new password"
              aria-invalid={errors.newPassword ? "true" : undefined}
            />
            <FieldError errors={[errors.newPassword]} />
          </Field>

          <Field
            data-invalid={Boolean(errors.confirmPassword)}
            className="gap-1.5"
          >
            <FieldLabel>Confirm Password</FieldLabel>
            <Input
              type="password"
              {...register("confirmPassword")}
              autoComplete="new-password"
              placeholder="Confirm new password"
              aria-invalid={errors.confirmPassword ? "true" : undefined}
            />
            <FieldError errors={[errors.confirmPassword]} />
          </Field>

          <DialogFooter variant="form">
            <DialogClose
              render={
                <Button variant="outline" type="button">
                  Close
                </Button>
              }
            />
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
