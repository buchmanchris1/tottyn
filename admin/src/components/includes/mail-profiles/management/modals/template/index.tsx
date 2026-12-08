"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { IoAdd as PlusIcon } from "react-icons/io5";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { emptyField } from "./data";
import {
  fieldKeyPattern,
  templateSchema,
  type TemplateFormData,
} from "./schema";
import TemplateEditor from "./template-editor";
import TemplateField from "./template-field";

interface TemplateDialogProps {
  initialValues?: TemplateFormData;
  onClose: () => void;
}

export default function TemplateDialog({
  initialValues,
  onClose,
}: TemplateDialogProps) {
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<TemplateFormData>({
    resolver: zodResolver(templateSchema),
    mode: "onChange",
    defaultValues: initialValues ?? { name: "", fields: [], body: "" },
  });
  const { fields, append, remove } = useFieldArray({ control, name: "fields" });
  const definitions = useWatch({ control, name: "fields" });
  const keys = [
    ...new Set(
      definitions
        .filter(
          ({ key, label }) => fieldKeyPattern.test(key.trim()) && label.trim(),
        )
        .map(({ key }) => key.trim()),
    ),
  ];

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent
        title={initialValues ? "Edit Template" : "Add Template"}
      >
        <form
          noValidate
          onSubmit={handleSubmit(() => onClose())}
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
          <section className="space-y-4" aria-label="Template fields">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-lg font-semibold text-gray-800 dark:text-white/90">
                  Template Fields
                </h3>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
                  Define fields to insert as {"{{fieldName}}"} in the email.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => append(emptyField)}
              >
                <PlusIcon className="size-4" /> Add Template Field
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
                  keys={keys}
                  invalid={Boolean(errors.body)}
                  onChange={field.onChange}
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
                <Button type="button" variant="outline">
                  Close
                </Button>
              }
            />
            <Button type="submit">
              {initialValues ? "Save Changes" : "Add Template"}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
