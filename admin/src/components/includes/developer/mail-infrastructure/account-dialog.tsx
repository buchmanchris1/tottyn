"use client";
import { useId, useState, type FormEvent } from "react";
import { IoMail } from "react-icons/io5";
import { SiGmail } from "react-icons/si";
import toast from "react-hot-toast";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { MailboxError, mailboxRequest, type Mailbox } from "./data";

const fields = [
  { name: "name", label: "Mailbox name", type: "text" },
  { name: "email", label: "Mailbox email", type: "email" },
  { name: "password", label: "App password", type: "password" },
] as const;

const providers = [
  { value: "gmail", label: "Gmail", matches: /^gmail$/i, Icon: SiGmail, color: "text-red-600 dark:text-red-400" },
  { value: "zoho", label: "Zoho", matches: /^zoho(?: mail| workplace)?$/i, Icon: IoMail, color: "text-blue-600 dark:text-blue-400" },
] as const;

function ProviderLabel({ provider }: { provider: (typeof providers)[number] }) {
  const { Icon, label, color } = provider;
  return <><Icon aria-hidden className={"size-4 " + color} /><span>{label}</span></>;
}

export default function AccountDialog({ account, onClose, onSaved }: {
  account?: Mailbox; onClose: () => void; onSaved: () => void;
}) {
  const id = useId();
  const initialProvider = account ? providers.find(({ matches }) => matches.test(account.provider))?.value ?? "saved" : "";
  const [provider, setProvider] = useState<string>(initialProvider);
  const selected = providers.find(({ value }) => value === provider);
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const nextErrors: Record<string, string> = {};
    if (!provider) {
      nextErrors.provider = "Choose Gmail or Zoho.";
    }
    const name = String(values.name ?? "").trim();
    const email = String(values.email ?? "").trim();
    const password = String(values.password ?? "");
    if (!name) nextErrors.name = "Enter a mailbox name.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) nextErrors.email = "Enter a valid mailbox email.";
    if ((!account || provider !== initialProvider) && !password.trim()) nextErrors.password = "Enter the mailbox app password.";
    if (Object.keys(nextErrors).length) {
      setInvalid(nextErrors);
      setFormError("");
      shakeInvalidForm(form);
      return;
    }
    setBusy(true);
    try {
      const connection = account && provider === initialProvider
        ? { provider: account.provider, host: account.host, port: account.port, username: account.username === account.email ? values.email : account.username }
        : { preset: provider };
      await mailboxRequest("/account", "PUT", { ...values, ...connection, id: account?.id });
      toast.success("SMTP account saved.");
      onSaved();
    } catch (error) {
      const fields = error instanceof MailboxError ? error.fields : [];
      const message = error instanceof Error ? error.message : "Could not save the mailbox.";
      const fieldErrors = Object.fromEntries(fields.map((field) => [field, message]));
      setInvalid(fieldErrors);
      setFormError(fields.length ? "" : message);
      shakeInvalidForm(form);
    } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <FormDialogContent title={account ? "Edit SMTP" : "Add SMTP"}>
        <form className="mt-4 space-y-6" noValidate onSubmit={save}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={Boolean(invalid.provider)}>
              <FieldLabel htmlFor={id + "provider"}>Provider</FieldLabel>
              <Select value={provider || null} disabled={busy} onValueChange={(value) => {
                setProvider(value ?? "");
                setInvalid((current) => ({ ...current, provider: "" }));
              }}>
                <SelectTrigger id={id + "provider"} aria-invalid={Boolean(invalid.provider)}>
                  <SelectValue placeholder="Select a provider">{selected ? <ProviderLabel provider={selected} /> : provider === "saved" ? account?.provider : undefined}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {providers.map((option) => <SelectItem key={option.value} value={option.value} label={option.label}><ProviderLabel provider={option} /></SelectItem>)}
                  {initialProvider === "saved" && <SelectItem value="saved"><IoMail aria-hidden />{account?.provider}</SelectItem>}
                </SelectContent>
              </Select>
              <FieldError>{invalid.provider}</FieldError>
            </Field>
            {fields.map(({ name, label, type }) => (
              <Field key={name} data-invalid={Boolean(invalid[name])}>
                <FieldLabel htmlFor={id + name}>{label}</FieldLabel>
                <Input id={id + name} name={name} type={type} disabled={busy}
                  defaultValue={name === "password" ? "" : account?.[name]}
                  required={name !== "password" || !account || provider !== initialProvider}
                  autoComplete={name === "password" ? "new-password" : "off"}
                  placeholder={name === "password" && account && provider === initialProvider ? "Leave blank to keep current password" : undefined}
                  aria-invalid={Boolean(invalid[name])}
                  onChange={() => setInvalid((current) => ({ ...current, [name]: "" }))}
                />
                <FieldError>{invalid[name]}</FieldError>
              </Field>
            ))}
          </div>
          <DialogFooter variant="form">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" className="w-full sm:w-32" disabled={busy} aria-busy={busy} aria-label="Save Account">
              {busy ? <Spinner /> : "Save Account"}
            </Button>
          </DialogFooter>
          {formError && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{formError}</p>}
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
