"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/utils";
import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { subjectLimit, subjectSchema, type SubjectFormData } from "./schema";
import MailPreview from "../mail-preview";

interface SubjectDialogProps {
  initialValues?: SubjectFormData;
  onClose: () => void;
}

const inputToken = "{{input}}";

export default function SubjectDialog({
  initialValues,
  onClose,
}: SubjectDialogProps) {
  const counterId = useId();
  const subjectInput = useRef<HTMLInputElement>(null);
  const {
    register,
    control,
    getValues,
    setValue,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm<SubjectFormData>({
    resolver: zodResolver(subjectSchema),
    mode: "onChange",
    defaultValues: initialValues ?? { name: "", subject: "" },
  });
  const subject = useWatch({ control, name: "subject" });
  const subjectField = register("subject");
  const action = initialValues ? "Save Changes" : "Add Subject";

  const insertInput = () => {
    const input = subjectInput.current;
    const current = getValues("subject");
    const start = input?.selectionStart ?? current.length;
    const end = input?.selectionEnd ?? start;

    setValue(
      "subject",
      current.slice(0, start) + inputToken + current.slice(end),
      {
        shouldDirty: true,
        shouldValidate: true,
      },
    );
    if (input) {
      input.focus();
      input.setSelectionRange(
        start + inputToken.length,
        start + inputToken.length,
      );
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent title={initialValues ? "Edit Subject" : "Add Subject"}>
        <form
          noValidate
          onSubmit={handleSubmit(() => onClose())}
          className="mt-4 space-y-6"
        >
          <div className="space-y-4">
            <Field data-invalid={Boolean(errors.name)}>
              <FieldLabel className="mb-1.5 block">
                Subject Name <span className="text-red-500">*</span>
              </FieldLabel>
              <Input
                {...register("name")}
                placeholder="e.g. Welcome"
                required
                aria-invalid={Boolean(errors.name)}
              />
              <FieldError errors={[errors.name]} />
            </Field>
            <Field data-invalid={Boolean(errors.subject)}>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
                <FieldLabel>
                  Subject <span className="text-red-500">*</span>
                </FieldLabel>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={insertInput}
                >
                  Insert {inputToken}
                </Button>
              </div>
              <Input
                {...subjectField}
                ref={(element) => {
                  subjectField.ref(element);
                  subjectInput.current = element;
                }}
                placeholder="Enter an email subject"
                aria-describedby={counterId}
                required
                aria-invalid={Boolean(errors.subject)}
              />
              <div className="flex flex-wrap justify-between gap-2">
                <FieldError errors={[errors.subject]} />
                <p
                  id={counterId}
                  className={cn(
                    "ms-auto text-xs tabular-nums",
                    subject.length > subjectLimit
                      ? "text-red-600 dark:text-red-400"
                      : "text-gray-500 dark:text-gray-400",
                  )}
                >
                  {subject.length} / {subjectLimit} characters
                </p>
              </div>
            </Field>
          </div>

          <MailPreview subject={subject} />

          <DialogFooter variant="form">
            <DialogClose
              render={
                <Button type="button" variant="outline">
                  Close
                </Button>
              }
            />
            <Button type="submit" disabled={!isValid}>
              {action}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
