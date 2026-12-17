"use client";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import ComponentCard from "@/components/common/component-card";
import { TextButton } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import { MailboxError, mailboxRequest, type MailboxSettings } from "./data";

export default function SendingSettings({ settings, mailboxCount, onSaved, server = false }: {
  server?: boolean; settings: MailboxSettings; mailboxCount: number; onSaved: () => void;
}) {
  const [saving, setSaving] = useState({ limit: false, cooldown: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function save(event: FormEvent<HTMLFormElement>, section: "limit" | "cooldown") {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const patch = section === "limit"
      ? { dailyLimit: Number(form.get("dailyLimit")) }
      : { cooldownMin: Number(form.get("cooldownMin")), cooldownMax: Number(form.get("cooldownMax")) };
    setSaving((current) => ({ ...current, [section]: true }));
    try {
      await mailboxRequest(server ? "/server/settings" : "/settings", "PATCH", patch);
      toast.success(section === "limit" ? "Sending limit saved." : "Cooldown range saved.");
      onSaved();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save settings.";
      toast.error(message);
      if (error instanceof MailboxError && error.fields.length) {
        const invalid = Object.fromEntries(error.fields.map((field) => [field, message]));
        setErrors((current) => ({ ...current, ...invalid }));
        shakeInvalidForm(formElement);
      }
    } finally {
      setSaving((current) => ({ ...current, [section]: false }));
    }
  }
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <ComponentCard title={<>{server ? "Server" : "Mailbox"} Sending Limit <span className="ms-1 inline-flex min-w-5 -translate-y-1 items-center justify-center rounded-full bg-orange-400 px-1.5 text-xs font-semibold text-gray-950 tabular-nums ring-2 ring-orange-400/20 dark:ring-orange-400/30">{(mailboxCount * settings.dailyLimit).toLocaleString()}<span className="sr-only"> total emails per day</span></span></>} variant="seamless">
        <form className="space-y-5" noValidate onSubmit={(event) => void save(event, "limit")}>
          <Field data-invalid={Boolean(errors.dailyLimit)}>
            <FieldLabel htmlFor={server ? "server-daily-limit" : "daily-limit"} className="pointer-events-none opacity-0 max-md:sr-only">Daily limit per {server ? "API" : "mailbox"}</FieldLabel>
            <Input id={server ? "server-daily-limit" : "daily-limit"} name="dailyLimit" type="number" required min={1} max={100000}
              defaultValue={settings.dailyLimit} disabled={saving.limit} aria-invalid={Boolean(errors.dailyLimit)}
              onChange={() => setErrors((current) => ({ ...current, dailyLimit: "" }))} />
            <FieldError>{errors.dailyLimit}</FieldError>
          </Field>
          <div className="flex justify-end">
            <TextButton type="submit" className="w-full md:w-36" pending={saving.limit}>Save Limit</TextButton>
          </div>
        </form>
      </ComponentCard>
      <ComponentCard title={server ? "Server Cooldown Range" : "Cooldown Range"} variant="seamless">
        <form className="space-y-5" noValidate onSubmit={(event) => void save(event, "cooldown")}>
          <div className="grid grid-cols-2 gap-4">
            <Field data-invalid={Boolean(errors.cooldownMin)}>
              <FieldLabel htmlFor={server ? "server-cooldown-min" : "cooldown-min"}>Min (seconds)</FieldLabel>
              <Input id={server ? "server-cooldown-min" : "cooldown-min"} name="cooldownMin" type="number" required min={30} max={90}
                defaultValue={settings.cooldownMin} disabled={saving.cooldown} aria-invalid={Boolean(errors.cooldownMin)}
                onChange={() => setErrors((current) => ({ ...current, cooldownMin: "" }))} />
              <FieldError>{errors.cooldownMin}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.cooldownMax)}>
              <FieldLabel htmlFor={server ? "server-cooldown-max" : "cooldown-max"}>Max (seconds)</FieldLabel>
              <Input id={server ? "server-cooldown-max" : "cooldown-max"} name="cooldownMax" type="number" required min={30} max={90}
                defaultValue={settings.cooldownMax} disabled={saving.cooldown} aria-invalid={Boolean(errors.cooldownMax)}
                onChange={() => setErrors((current) => ({ ...current, cooldownMax: "" }))} />
              <FieldError>{errors.cooldownMax}</FieldError>
            </Field>
          </div>
          <div className="flex justify-end">
            <TextButton type="submit" className="w-full md:w-36" pending={saving.cooldown}>Save Range</TextButton>
          </div>
        </form>
      </ComponentCard>
    </div>
  );
}
