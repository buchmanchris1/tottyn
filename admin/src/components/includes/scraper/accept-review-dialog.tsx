"use client";

import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { tsdrCaseUrl } from "@/utils/tsdr-case-url";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
import { useState } from "react";
import type { Lead } from "../leads/pool/types";

export type ReviewContact = Omit<Lead, "serialNumber" | "emailProvider" | "emailProviders">;

const fields = [
  { name: "correspondentName", label: "Correspondent Name", type: "text" },
  { name: "correspondentEmail", label: "Correspondent Emails", type: "text" },
  { name: "correspondentPhone", label: "Correspondent Phone", type: "tel" },
  { name: "correspondentAddress", label: "Correspondent Address", type: "text" },
] as const;

export default function AcceptReviewDialog({ serial, draft, saving, onClose, onSave }: {
  serial: string;
  draft?: Partial<ReviewContact>;
  saving: boolean;
  onClose: () => void;
  onSave: (contact: Record<string, FormDataEntryValue>) => Promise<string[]>;
}) {
  const [invalidFields, setInvalidFields] = useState<string[]>([]);
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !saving) onClose(); }}>
      <FormDialogContent title="Accept lead?">
        <form className="mt-5 space-y-5" noValidate onSubmit={async (event) => {
          event.preventDefault();
          if (!draft || saving) return;
          const form = event.currentTarget;
          const invalid = await onSave(Object.fromEntries(new FormData(form)));
          if (!form.isConnected) return;
          setInvalidFields(invalid);
          shakeInvalidInputs(Array.from(form.querySelectorAll("input")).filter(({ name }) => invalid.includes(name)));
        }}>
          <p className="text-sm text-gray-500 dark:text-gray-400">Are you sure you want to add this lead to the lead pool?</p>
          <div className="space-y-2">
            <label htmlFor="review-serial" className="block text-sm font-medium">Serial Number</label>
            <Input id="review-serial" value={serial} readOnly />
            <a href={tsdrCaseUrl(serial)} target="_blank" rel="noopener noreferrer" className="inline-block text-sm text-brand-600 underline underline-offset-2 dark:text-brand-400">
              View USPTO case
            </a>
          </div>
          {draft ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {fields.map(({ name, label, type }) => (
                <div key={name} className={name === "correspondentAddress" ? "space-y-2 sm:col-span-2" : "space-y-2"}>
                  <label htmlFor={name} className="block text-sm font-medium">{label}</label>
                  <Input id={name} name={name} type={type}
                    defaultValue={name === "correspondentEmail" ? draft.correspondentEmails?.join(", ") ?? draft[name] ?? "" : draft[name] ?? ""}
                    placeholder={name === "correspondentEmail" ? "Separate addresses with commas" : undefined} disabled={saving}
                    aria-invalid={invalidFields.includes(name) || undefined}
                    onChange={() => setInvalidFields((current) => current.filter((field) => field !== name))}
                    required={name === "correspondentName" || name === "correspondentEmail"} />
                </div>
              ))}
            </div>
          ) : <Spinner aria-label="Loading correspondent details" />}
          <DialogFooter variant="form">
            <Button type="button" variant="outline" className="w-full sm:w-40" disabled={saving} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!draft || saving} aria-busy={saving} aria-label={saving ? "Accept" : undefined} className="relative w-full sm:w-40">
              <span className={saving ? "invisible" : undefined}>Accept</span>
              {saving && <Spinner className="absolute" aria-hidden="true" />}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
