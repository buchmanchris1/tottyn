import { useEffect, useState } from "react";
import ComponentCard from "@/components/common/component-card";
import { useMailProfiles } from "@/components/includes/mail-profiles/use-mail-profiles";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import CampaignProgressCard from "./campaign-progress-card";
import {
  countStages,
  draft,
  fictional,
  samplePool,
  simulate,
  type Command,
} from "./simulation";

const example = {
  id: "example",
  name: "Example profile",
  sender: "Demo team",
  subject: "Sample record {{serialNumber}}",
  body: "Hello {{correspondentName}}, this is a simulation for {{correspondentEmail}}.",
};

export default function SimulationPanel() {
  const { data, failed, refresh } = useMailProfiles();
  const [run, setRun] = useState(draft);
  const [target, setTarget] = useState(fictional.length);
  const [profile, setProfile] = useState(example.id);
  const [second, setSecond] = useState("none");
  const profiles = [
    example,
    ...(data?.profiles.flatMap((item) => {
      const template = data.templates.find((t) => t.id === item.template);
      const subject = data.subjects.find((s) => s.id === item.subject);
      const sender = data["sender-names"].find((s) => s.id === item.senderName);
      return template && subject && sender
        ? [
            {
              id: item.id,
              name: item.name,
              subject: subject.subject,
              body: template.body,
              sender: sender.name,
            },
          ]
        : [];
    }) ?? []),
  ];
  const active = run.phase === "running" || run.phase === "paused";
  const editing = run.phase === "draft";
  const counts = countStages(run.rows);
  function act(command: Command) {
    setRun((current) => simulate(current, command, target));
  }
  useEffect(() => {
    if (run.phase !== "running") return;
    const timer = window.setInterval(
      () => setRun((current) => simulate(current, "tick")),
      850,
    );
    return () => window.clearInterval(timer);
  }, [run.phase]);

  return (
    <>
      <ComponentCard title="Simulation setup" variant="seamless">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          {samplePool.leads} fictional leads · {samplePool.uniqueAddresses}{" "}
          unique addresses · {samplePool.suppressed} suppressed ·{" "}
          {samplePool.recipients} eligible. Choose a second profile to split the
          selected recipients between two campaigns.
        </p>
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            {
              label: "Mail profile",
              value: profile,
              set: setProfile,
              items: profiles,
            },
            {
              label: "Second profile",
              value: second,
              set: setSecond,
              items: [{ id: "none", name: "Single campaign" }, ...profiles],
            },
          ].map(({ label, value, set, items }) => (
            <Field key={label}>
              <FieldLabel>{label}</FieldLabel>
              <Select
                disabled={
                  !editing || (label === "Second profile" && target === 1)
                }
                items={items.map((p) => ({ value: p.id, label: p.name }))}
                value={value}
                onValueChange={(id) => id && set(id)}
              >
                <SelectTrigger aria-label={label}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {items.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ))}
          <Field>
            <FieldLabel>Recipients</FieldLabel>
            <Select
              disabled={!editing}
              value={String(target)}
              onValueChange={(v) => {
                if (v) {
                  setTarget(Number(v));
                  if (v === "1") setSecond("none");
                }
              }}
            >
              <SelectTrigger aria-label="Recipients">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {fictional.map((row, i) => (
                  <SelectItem key={row.email} value={String(i + 1)}>
                    {i + 1}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        {failed && (
          <div className="flex flex-wrap items-center gap-3 text-sm text-gray-600 dark:text-gray-300">
            Saved profiles unavailable. The example profile is ready.
            <Button variant="outline" onClick={refresh}>
              Retry
            </Button>
          </div>
        )}
      </ComponentCard>
      <CampaignProgressCard
        title={`Simulation · ${run.phase}`}
        statuses={counts}
        running={run.phase === "running"}
        paused={run.phase === "paused"}
        canStart={editing}
        onAction={() =>
          act(editing ? "start" : run.phase === "running" ? "pause" : "resume")
        }
        resetAction={
          <>
            {active && (
              <Button variant="outline" onClick={() => act("cancel")}>
                Cancel
              </Button>
            )}
            {run.phase === "completed" && counts.failed > 0 && (
              <Button variant="outline" onClick={() => act("retry")}>
                Retry failed
              </Button>
            )}
            <Button
              variant="destructive"
              className="w-22"
              disabled={editing}
              onClick={() => act("reset")}
            >
              Reset
            </Button>
          </>
        }
      />
      <ComponentCard title="Mock inbox" variant="seamless">
        <p className="text-sm text-gray-600 dark:text-gray-300">
          Plain-text previews only. Open a record to inspect its message. No
          mail leaves this browser.
        </p>
        <div className="divide-y divide-gray-100 dark:divide-gray-800">
          {fictional.slice(0, target).map(({ serial, name, email }, i) => {
            const campaign =
              second !== "none" && i >= Math.ceil(target / 2) ? 2 : 1;
            const settings =
              profiles.find(
                (p) => p.id === (campaign === 2 ? second : profile),
              ) ?? example;
            const fields: Record<string, string> = {
              serialNo: serial,
              serialNumber: serial,
              correspondentName: name,
              correspondentEmail: email,
              correspondentPhone: "555-0100",
              correspondentAddress: "1 Example Street",
            };
            const render = (text: string) =>
              text.replace(/\{\{\s*([A-Za-z_]\w*)\s*\}\}/g, (_, key: string) =>
                Object.hasOwn(fields, key) ? fields[key] : "[sample]",
              );
            return (
              <details
                key={email}
                className="py-3 text-sm text-gray-700 dark:text-gray-300"
              >
                <summary className="cursor-pointer wrap-anywhere">
                  {serial} · {email} · {run.rows[i] ?? "Preview"}
                </summary>
                <div className="mt-3 space-y-2 rounded-lg bg-gray-50 p-4 wrap-anywhere dark:bg-gray-800">
                  <p>
                    Campaign {campaign} · {settings.sender}
                  </p>
                  <p className="font-semibold">{render(settings.subject)}</p>
                  <p className="whitespace-pre-wrap">{render(settings.body)}</p>
                </div>
              </details>
            );
          })}
        </div>
      </ComponentCard>
    </>
  );
}
