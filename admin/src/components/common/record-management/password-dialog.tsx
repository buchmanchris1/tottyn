"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import { useId, useRef, useState } from "react";

interface PasswordDialogProps {
  onClose: () => void;
  onConfirm: () => void;
}

export default function PasswordDialog({
  onClose,
  onConfirm,
}: PasswordDialogProps) {
  const id = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [password, setPassword] = useState("");
  const [invalid, setInvalid] = useState(false);
  const [loading, setLoading] = useState(false);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <FormDialogContent title="Confirm Password">
        <form
          ref={formRef}
          noValidate
          className="mt-4 space-y-6"
          onSubmit={async (event) => {
            event.preventDefault();
            if (!password.trim()) {
              setInvalid(true);
              if (formRef.current) shakeInvalidForm(formRef.current);
              return;
            }
            setLoading(true);
            try {
              await onConfirm();
            } finally {
              setLoading(false);
            }
          }}
        >
          <Field>
            <FieldLabel htmlFor={id}>Account password</FieldLabel>
            <Input
              id={id}
              type="password"
              placeholder="Enter your account password to reveal"
              autoComplete="off"
              value={password}
              onChange={(event) => {
                setPassword(event.target.value);
                if (event.target.value.trim()) setInvalid(false);
              }}
              aria-invalid={invalid}
            />
            {invalid && (
              <p className="text-sm text-red-500">
                Account password is required.
              </p>
            )}
          </Field>
          <DialogFooter variant="form">
            <DialogClose render={<Button variant="outline" />}>
              Cancel
            </DialogClose>
            <Button
              type="submit"
              className="relative h-10 w-40"
              disabled={loading}
              aria-busy={loading}
            >
              <span className={loading ? "invisible" : undefined}>Reveal</span>
              {loading && <Spinner className="absolute" aria-hidden="true" />}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
