"use client";

import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Spinner } from "@/components/ui/spinner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import MailPreview from "../mail-preview";
import { senderNameSchema, type SenderNameFormData } from "./schema";

interface SenderNameDialogProps {
  initialName?: string;
  onClose: () => void;
  onSave: (values: SenderNameFormData) => Promise<void>;
}

export default function SenderNameDialog({
  initialName,
  onClose,
  onSave,
}: SenderNameDialogProps) {
  const isEditing = initialName !== undefined;
  const {
    register,
    control,
    handleSubmit,
    formState: { isSubmitting, errors },
  } = useForm<SenderNameFormData>({
    resolver: zodResolver(senderNameSchema),
    mode: "onChange",
    defaultValues: { name: initialName ?? "" },
  });
  const name = useWatch({ control, name: "name" });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <FormDialogContent
        title={isEditing ? "Edit Sender Name" : "Add Sender Name"}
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
              Sender Name <span className="text-red-500">*</span>
            </FieldLabel>
            <Input
              {...register("name")}
              placeholder="e.g. Alex Morgan"
              required
              aria-invalid={Boolean(errors.name)}
            />
            <FieldError errors={[errors.name]} />
          </Field>

          <MailPreview
            subject="Subject preview"
            senderName={name}
          />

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
