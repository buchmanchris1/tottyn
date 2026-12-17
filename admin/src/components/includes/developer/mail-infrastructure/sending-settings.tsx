"use client";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { shakeInvalidForm } from "@/utils/shake-invalid-inputs";
import { mailboxRequest, type MailboxSettings } from "./data";

export default function SendingSettings({ settings, mailboxCount, onSaved, server = false }: {
  server?: boolean; settings: MailboxSettings; mailboxCount: number; onSaved: () => void;
}) {
  const [busy, setBusy] = useState<"limit" | "cooldown">();
  const [errors, setErrors] = useState<Record<string, string>>({});
  async function save(event: FormEvent<HTMLFormElement>, section: "limit" | "cooldown") {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const next = { ...settings };
    for (const field of ["dailyLimit", "cooldownMin", "cooldownMax"] as const) {
      if (form.has(field)) next[field] = Number(form.get(field));
    }
    const fieldErrors: Record<string, string> = {};
    if (section === "limit" && (!Number.isInteger(next.dailyLimit) || next.dailyLimit < 1 || next.dailyLimit > 100000)) {
      fieldErrors.dailyLimit = "Enter a whole number from 1 to 100,000.";
    }
    if (section === "cooldown") {
      if (!Number.isInteger(next.cooldownMin) || next.cooldownMin < 30 || next.cooldownMin > 90) fieldErrors.cooldownMin = "Enter a whole number from 30 to 90.";
      if (!Number.isInteger(next.cooldownMax) || next.cooldownMax < 30 || next.cooldownMax > 90) fieldErrors.cooldownMax = "Enter a whole number from 30 to 90.";
      if (!fieldErrors.cooldownMin && !fieldErrors.cooldownMax && next.cooldownMin > next.cooldownMax) fieldErrors.cooldownMax = "Maximum must be at least the minimum.";
    }
    setErrors((current) => ({ ...current, ...fieldErrors }));
    if (Object.keys(fieldErrors).length) {
      toast.error(Object.values(fieldErrors)[0]);
      shakeInvalidForm(formElement);
      return;
    }
    setBusy(section);
    try {
      await mailboxRequest(server ? "/server/settings" : "/settings", "PATCH", next);
      toast.success(section === "limit" ? "Sending limit saved." : "Cooldown range saved.");
      onSaved();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save settings.";
      toast.error(message);
      const field = section === "limit" ? "dailyLimit" : "cooldownMax";
      setErrors((current) => ({ ...current, [field]: message }));
      shakeInvalidForm(formElement);
    } finally { setBusy(undefined); }
  }
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <ComponentCard title={<>{server ? "Server" : "Mailbox"} Sending Limit <span className="ms-1 inline-flex min-w-5 -translate-y-1 items-center justify-center rounded-full bg-orange-400 px-1.5 text-xs font-semibold text-gray-950 tabular-nums ring-2 ring-orange-400/20 dark:ring-orange-400/30">{(mailboxCount * settings.dailyLimit).toLocaleString()}<span className="sr-only"> total emails per day</span></span></>} variant="seamless">
        <form className="space-y-5" noValidate onSubmit={(event) => void save(event, "limit")}>
          <Field data-invalid={Boolean(errors.dailyLimit)}>
            <FieldLabel htmlFor={server ? "server-daily-limit" : "daily-limit"} className="pointer-events-none opacity-0 max-md:sr-only">Daily limit per {server ? "API" : "mailbox"}</FieldLabel>
            <Input id={server ? "server-daily-limit" : "daily-limit"} name="dailyLimit" type="number" required min={1} max={100000}
              defaultValue={settings.dailyLimit} disabled={Boolean(busy)} aria-invalid={Boolean(errors.dailyLimit)}
              onChange={() => setErrors((current) => ({ ...current, dailyLimit: "" }))} />
            <FieldError>{errors.dailyLimit}</FieldError>
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="outline" className="w-full md:w-36" disabled={Boolean(busy)} aria-busy={busy === "limit"} aria-label="Save Limit">{busy === "limit" ? <Spinner /> : "Save Limit"}</Button>
          </div>
        </form>
      </ComponentCard>
      <ComponentCard title={server ? "Server Cooldown Range" : "Cooldown Range"} variant="seamless">
        <form className="space-y-5" noValidate onSubmit={(event) => void save(event, "cooldown")}>
          <div className="grid grid-cols-2 gap-4">
            <Field data-invalid={Boolean(errors.cooldownMin)}>
              <FieldLabel htmlFor={server ? "server-cooldown-min" : "cooldown-min"}>Min (seconds)</FieldLabel>
              <Input id={server ? "server-cooldown-min" : "cooldown-min"} name="cooldownMin" type="number" required min={30} max={90}
                defaultValue={settings.cooldownMin} disabled={Boolean(busy)} aria-invalid={Boolean(errors.cooldownMin)}
                onChange={() => setErrors((current) => ({ ...current, cooldownMin: "" }))} />
              <FieldError>{errors.cooldownMin}</FieldError>
            </Field>
            <Field data-invalid={Boolean(errors.cooldownMax)}>
              <FieldLabel htmlFor={server ? "server-cooldown-max" : "cooldown-max"}>Max (seconds)</FieldLabel>
              <Input id={server ? "server-cooldown-max" : "cooldown-max"} name="cooldownMax" type="number" required min={30} max={90}
                defaultValue={settings.cooldownMax} disabled={Boolean(busy)} aria-invalid={Boolean(errors.cooldownMax)}
                onChange={() => setErrors((current) => ({ ...current, cooldownMax: "" }))} />
              <FieldError>{errors.cooldownMax}</FieldError>
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" variant="outline" className="w-full md:w-36" disabled={Boolean(busy)} aria-busy={busy === "cooldown"} aria-label="Save Range">{busy === "cooldown" ? <Spinner /> : "Save Range"}</Button>
          </div>
        </form>
      </ComponentCard>
    </div>
  );
}
