"use client";

import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/utils";
import { zodResolver } from "@hookform/resolvers/zod";
import { useId, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import InsertFieldSelect from "../insert-field-select";
import { emptyField } from "../template/data";
import TemplateField from "../template/template-field";
import { useConfirmedFields } from "../template/use-confirmed-fields";
import type { TemplateFormData } from "../template/schema";
import { subjectFields, subjectLimit, subjectSchema, type SubjectFormData } from "./schema";
import MailPreview from "../mail-preview";

interface SubjectDialogProps {
  initialValues?: SubjectFormData;
  onClose: () => void;
  onSave: (values: SubjectFormData) => Promise<void>;
}

export default function SubjectDialog({
  initialValues,
  onClose,
  onSave,
}: SubjectDialogProps) {
  const counterId = useId();
  const subjectInput = useRef<HTMLInputElement>(null);
  const form = useForm<TemplateFormData>({
    resolver: zodResolver(subjectSchema),
    mode: "onChange",
    defaultValues: { name: initialValues?.name ?? "", body: initialValues?.subject ?? "", fields: subjectFields(initialValues) },
  });
  const {
    register,
    control,
    getValues,
    setValue,
    handleSubmit,
    setError,
    formState: { isSubmitting, errors },
  } = form;
  const { fields, append, remove, added, add, confirmedFields } = useConfirmedFields(form);
  const subject = useWatch({ control, name: "body" });
  const subjectField = register("body");

  const insertInput = (key: string) => {
    const inputToken = "{{" + key + "}}";
    const input = subjectInput.current;
    const current = getValues("body");
    const start = input?.selectionStart ?? current.length;
    const end = input?.selectionEnd ?? start;

    setValue(
      "body",
      current.slice(0, start) + inputToken + current.slice(end),
      {
        shouldDirty: true,
        shouldValidate: true,
      },
    );
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + inputToken.length, start + inputToken.length);
    });
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <FormDialogContent title={initialValues ? "Edit Subject" : "Add Subject"}>
        <form
          noValidate
          onSubmit={(event) => {
            const formElement = event.currentTarget;
            void handleSubmit(async (values) => {
              const draftIndex = added.indexOf(false);
              if (draftIndex !== -1) {
                setError(`fields.${draftIndex}.key`, { type: "validate", message: "Click Add or Save on this field first." }, { shouldFocus: true });
                shakeInvalidForm(formElement);
                return;
              }
              await onSave({ name: values.name, subject: values.body, fields: values.fields });
            }, () => shakeInvalidForm(formElement))(event);
          }}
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
            <section className="space-y-3" aria-label="Subject fields">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-semibold text-gray-800 dark:text-white/90">Subject Fields</h3>
                <Button type="button" variant="outline" size="sm" disabled={isSubmitting} onClick={() => append(emptyField)}>Add Subject Field</Button>
              </div>
              {fields.map((field, index) => <TemplateField key={field.id} index={index} register={register}
                control={control} errors={errors.fields} onRemove={() => remove(index)}
                added={added[index]} onAdd={() => add(index)} />)}
            </section>
            <Field data-invalid={Boolean(errors.body)}>
              <div className="flex flex-wrap items-center justify-between gap-2 pb-1.5">
                <FieldLabel>
                  Subject <span className="text-red-500">*</span>
                </FieldLabel>
                <InsertFieldSelect fields={confirmedFields} disabled={isSubmitting} onInsert={insertInput} />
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
                aria-invalid={Boolean(errors.body)}
              />
              <div className="flex flex-wrap justify-between gap-2">
                <FieldError errors={[errors.body]} />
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

          <MailPreview subject={subject} senderName="Name preview" />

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
