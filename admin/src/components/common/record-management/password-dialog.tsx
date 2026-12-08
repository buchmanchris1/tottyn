"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useId } from "react";

interface PasswordDialogProps {
  onClose: () => void;
  onConfirm: () => void;
}

export default function PasswordDialog({
  onClose,
  onConfirm,
}: PasswordDialogProps) {
  const id = useId();

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent title="Confirm Password">
        <form
          className="mt-4 space-y-6"
          onSubmit={(event) => {
            event.preventDefault();
            onConfirm();
          }}
        >
          <Field>
            <FieldLabel htmlFor={id}>Account password</FieldLabel>
            <Input
              id={id}
              type="password"
              placeholder="Enter your account password to reveal"
              autoComplete="off"
            />
          </Field>
          <DialogFooter variant="form">
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button type="submit">Reveal Password</Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
