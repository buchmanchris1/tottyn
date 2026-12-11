"use client";

import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { emptyField } from "./data";
import {
  templateSchema,
  type TemplateFormData,
} from "./schema";
import TemplateEditor from "./template-editor";
import TemplateField from "./template-field";
import { useConfirmedFields } from "./use-confirmed-fields";

interface TemplateDialogProps {
  initialValues?: TemplateFormData;
  onClose: () => void;
  onSave: (values: TemplateFormData) => Promise<void>;
}

export default function TemplateDialog({
  initialValues,
  onClose,
  onSave,
}: TemplateDialogProps) {
  const form = useForm<TemplateFormData>({
    resolver: zodResolver(templateSchema),
    mode: "onChange",
    defaultValues: initialValues ?? { name: "", fields: [], body: "" },
  });
  const {
    register,
    control,
    handleSubmit,
    setValue,
    setError,
    formState: { isSubmitting, errors },
  } = form;
  const { fields, append, remove, added, add, confirmedFields } = useConfirmedFields(form);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <FormDialogContent
        title={initialValues ? "Edit Template" : "Add Template"}
      >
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
              await onSave(values);
            }, () => shakeInvalidForm(formElement))(event);
          }}
          className="mt-4 space-y-6"
        >
          <Field data-invalid={Boolean(errors.name)}>
            <FieldLabel className="mb-1.5 block">
              Template Name <span className="text-red-500">*</span>
            </FieldLabel>
            <Input
              {...register("name")}
              placeholder="e.g. Welcome Message"
              aria-invalid={Boolean(errors.name)}
              required
            />
            <FieldError errors={[errors.name]} />
          </Field>
          <section className="space-y-3" aria-label="Template fields">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-gray-800 dark:text-white/90">Template Fields</h3>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSubmitting}
                onClick={() => append(emptyField)}
              >
                Add Template Field
              </Button>
            </div>
            {fields.map((field, index) => (
              <TemplateField
                key={field.id}
                index={index}
                control={control}
                register={register}
                errors={errors.fields}
                onRemove={() => remove(index)}
                added={added[index]}
                onAdd={() => add(index)}
              />
            ))}
          </section>
          <div className="space-y-2">
            <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
              Email Content <span className="text-red-500">*</span>
            </h3>
            <Controller
              control={control}
              name="body"
              render={({ field }) => (
                <TemplateEditor
                  initialText={initialValues?.body ?? ""}
                  initialHtml={initialValues?.bodyHtml}
                  fields={confirmedFields}
                  disabled={isSubmitting}
                  invalid={Boolean(errors.body)}
                  onChange={(body, bodyHtml) => {
                    field.onChange(body);
                    setValue("bodyHtml", bodyHtml);
                  }}
                />
              )}
            />
            {errors.body && (
              <p
                role="alert"
                className="text-sm text-red-600 dark:text-red-400"
              >
                {errors.body.message}
              </p>
            )}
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
