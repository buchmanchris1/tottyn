"use client";
import { useId, useState, type FormEvent } from "react";
import { IoMail } from "react-icons/io5";
import { SiGmail } from "react-icons/si";
import toast from "react-hot-toast";
import FormDialogContent from "@/components/common/form-dialog-content";
import { Button } from "@/components/ui/button";
import { Dialog, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { shakeInvalidInputs } from "@/utils/shake-invalid-inputs";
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
  const [invalid, setInvalid] = useState<string[]>([]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    if (!provider) {
      setInvalid(["provider"]);
      toast.error("Choose an SMTP provider.");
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
      const errors = error instanceof MailboxError ? error.fields : [];
      setInvalid(errors);
      shakeInvalidInputs(Array.from(form.querySelectorAll("input")).filter(({ name }) => errors.includes(name)));
      toast.error(error instanceof Error ? error.message : "Could not save the mailbox.");
    } finally { setBusy(false); }
  }
  return (
    <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
      <FormDialogContent title={account ? "Edit SMTP" : "Add SMTP"}>
        <form className="mt-4 space-y-6" onSubmit={save}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field data-invalid={invalid.includes("provider")}>
              <FieldLabel htmlFor={id + "provider"}>Provider</FieldLabel>
              <Select value={provider || null} disabled={busy} onValueChange={(value) => {
                setProvider(value ?? "");
                setInvalid((current) => current.filter((field) => field !== "provider"));
              }}>
                <SelectTrigger id={id + "provider"} aria-invalid={invalid.includes("provider")}>
                  <SelectValue placeholder="Select a provider">{selected ? <ProviderLabel provider={selected} /> : provider === "saved" ? account?.provider : undefined}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {providers.map((option) => <SelectItem key={option.value} value={option.value} label={option.label}><ProviderLabel provider={option} /></SelectItem>)}
                  {initialProvider === "saved" && <SelectItem value="saved"><IoMail aria-hidden />{account?.provider}</SelectItem>}
                </SelectContent>
              </Select>
            </Field>
            {fields.map(({ name, label, type }) => (
              <Field key={name} data-invalid={invalid.includes(name)}>
                <FieldLabel htmlFor={id + name}>{label}</FieldLabel>
                <Input id={id + name} name={name} type={type} disabled={busy}
                  defaultValue={name === "password" ? "" : account?.[name]}
                  required={name !== "password" || !account || provider !== initialProvider}
                  autoComplete={name === "password" ? "new-password" : "off"}
                  placeholder={name === "password" && account && provider === initialProvider ? "Leave blank to keep current password" : undefined}
                  aria-invalid={invalid.includes(name)}
                  onChange={() => setInvalid((current) => current.filter((value) => value !== name))}
                />
              </Field>
            ))}
          </div>
          <DialogFooter variant="form">
            <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
            <Button type="submit" className="w-full sm:w-32" disabled={busy} aria-busy={busy} aria-label="Save Account">
              {busy ? <Spinner /> : "Save Account"}
            </Button>
          </DialogFooter>
        </form>
      </FormDialogContent>
    </Dialog>
  );
}
