"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

const replyToSchema = z.object({
  address: z.string().trim().pipe(z.email("Enter a valid email address.")),
});

interface ReplyToDialogProps {
  initialAddress?: string;
  onClose: () => void;
}

export default function ReplyToDialog({
  initialAddress,
  onClose,
}: ReplyToDialogProps) {
  const isEditing = initialAddress !== undefined;
  const {
    register,
    handleSubmit,
    formState: { errors, isValid },
  } = useForm({
    resolver: zodResolver(replyToSchema),
    mode: "onChange",
    defaultValues: { address: initialAddress ?? "" },
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent
        title={isEditing ? "Edit Reply-To Address" : "Add Reply-To Address"}
      >
        <form
          className="mt-4 space-y-6"
          noValidate
          onSubmit={handleSubmit(() => onClose())}
        >
          <Field data-invalid={Boolean(errors.address)}>
            <FieldLabel htmlFor="reply-to-address">
              Reply-To Email <span className="text-red-500">*</span>
            </FieldLabel>
            <Input
              id="reply-to-address"
              type="email"
              placeholder="support@example.com"
              required
              aria-invalid={Boolean(errors.address)}
              {...register("address")}
            />
            <FieldError errors={[errors.address]} />
          </Field>
          <DialogFooter variant="form">
            <DialogClose
              render={
                <Button type="button" variant="outline">
                  Close
                </Button>
              }
            />
            <Button type="submit" disabled={!isValid}>
              {isEditing ? "Save Changes" : "Add Reply-To Address"}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
