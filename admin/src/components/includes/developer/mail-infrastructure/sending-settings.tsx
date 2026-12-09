"use client";
import { useState, type FormEvent } from "react";
import toast from "react-hot-toast";
import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { mailboxRequest, type MailboxSettings } from "./data";

export default function SendingSettings({ settings, mailboxCount, onSaved }: {
  settings: MailboxSettings; mailboxCount: number; onSaved: () => void;
}) {
  const [busy, setBusy] = useState<"limit" | "cooldown">();
  async function save(event: FormEvent<HTMLFormElement>, section: "limit" | "cooldown") {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const next = { ...settings };
    for (const field of ["dailyLimit", "cooldownMin", "cooldownMax"] as const) {
      if (form.has(field)) next[field] = Number(form.get(field));
    }
    if (next.cooldownMin > next.cooldownMax) {
      toast.error("Minimum cooldown must be at most the maximum.");
      return;
    }
    setBusy(section);
    try {
      await mailboxRequest("/settings", "PATCH", next);
      toast.success(section === "limit" ? "Sending limit saved." : "Cooldown range saved.");
      onSaved();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save mailbox settings.");
    } finally { setBusy(undefined); }
  }
  return (
    <div className="grid gap-6 md:grid-cols-2">
      <ComponentCard title={<>Mailbox Sending Limit <span className="ms-1 inline-flex min-w-5 -translate-y-1 items-center justify-center rounded-full bg-orange-400 px-1.5 text-xs font-semibold text-gray-950 tabular-nums ring-2 ring-orange-400/20 dark:ring-orange-400/30">{(mailboxCount * settings.dailyLimit).toLocaleString()}<span className="sr-only"> total emails per day</span></span></>} variant="seamless">
        <form className="space-y-5" onSubmit={(event) => void save(event, "limit")}>
          <Field>
            <FieldLabel htmlFor="daily-limit" className="pointer-events-none opacity-0 max-md:sr-only">Daily limit per mailbox</FieldLabel>
            <Input id="daily-limit" name="dailyLimit" type="number" required min={1} max={100000}
              defaultValue={settings.dailyLimit} disabled={Boolean(busy)} />
          </Field>
          <div className="flex justify-end">
            <Button type="submit" variant="outline" className="w-full md:w-36" disabled={Boolean(busy)} aria-busy={busy === "limit"} aria-label="Save Limit">{busy === "limit" ? <Spinner /> : "Save Limit"}</Button>
          </div>
        </form>
      </ComponentCard>
      <ComponentCard title="Cooldown Range" variant="seamless">
        <form className="space-y-5" onSubmit={(event) => void save(event, "cooldown")}>
          <div className="grid grid-cols-2 gap-4">
            <Field>
              <FieldLabel htmlFor="cooldown-min">Min (seconds)</FieldLabel>
              <Input id="cooldown-min" name="cooldownMin" type="number" required min={30} max={90}
                defaultValue={settings.cooldownMin} disabled={Boolean(busy)} />
            </Field>
            <Field>
              <FieldLabel htmlFor="cooldown-max">Max (seconds)</FieldLabel>
              <Input id="cooldown-max" name="cooldownMax" type="number" required min={30} max={90}
                defaultValue={settings.cooldownMax} disabled={Boolean(busy)} />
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
