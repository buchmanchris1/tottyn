"use client";

import { useEffect, useState } from "react";
import MailboxQuotaCard from "@/components/common/mailbox-quota-card";
import ComponentCard from "@/components/common/component-card";
import { Button } from "@/components/ui/button";
import { mailboxRequest, type MailboxData } from "@/components/includes/developer/mail-infrastructure/data";
import MailCooldownCard from "./mail-cooldown-card";
import { MailerStatsSkeleton } from "./mailer-skeleton";

export default function MailerStats() {
  const [limit, setLimit] = useState<number>();
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [sent, setSent] = useState(0);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);
  const [cooldownDuration, setCooldownDuration] = useState(0);
  const cooldownActive = cooldownRemaining > 0;

  useEffect(() => {
    const controller = new AbortController();
    void mailboxRequest<MailboxData>("", "GET", undefined, controller.signal).then((snapshot) => {
      if (controller.signal.aborted) return;
      const { accounts, settings } = snapshot;
      setLimit((snapshot.accountCount ?? accounts.length) * settings.dailyLimit);
      setSent(snapshot.sentToday ?? 0);
      setCooldownRemaining(snapshot.cooldownRemaining ?? 0);
      setCooldownDuration(snapshot.cooldownRemaining ? settings.cooldownSeconds ?? snapshot.cooldownRemaining : 0);
      setFailed(false);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (!cooldownActive) return;
    const ticker = window.setInterval(() => {
      setCooldownRemaining((remaining) => Math.max(0, remaining - 1));
    }, 1000);
    return () => window.clearInterval(ticker);
  }, [cooldownActive]);

  useEffect(() => {
    const onMailSent = (event: Event) => {
      const { cooldownSeconds } = (event as CustomEvent<{ cooldownSeconds: number }>).detail;
      setCooldownDuration(cooldownSeconds);
      setCooldownRemaining(cooldownSeconds);
      setSent((count) => count + 1);
    };
    window.addEventListener("tottyn:mail-sent", onMailSent);
    return () => window.removeEventListener("tottyn:mail-sent", onMailSent);
  }, []);

  if (limit === undefined && !failed) return <MailerStatsSkeleton />;

  return (
    <div className="grid grid-cols-1 gap-4 md:gap-6 lg:grid-cols-2">
      {failed ? (
        <ComponentCard title="Mailbox Quota" variant="metric">
          <div role="status" className="flex flex-wrap items-center gap-3">
            <p>Mailbox quota is unavailable.</p>
            <Button variant="outline" onClick={() => { setFailed(false); setReload((value) => value + 1); }}>Retry</Button>
          </div>
        </ComponentCard>
      ) : <MailboxQuotaCard sent={sent} limit={limit ?? 0} />}
      <MailCooldownCard
        remainingSeconds={cooldownRemaining}
        progress={cooldownDuration > 0 && cooldownRemaining > 0
          ? Math.min(100, Math.max(0, ((cooldownDuration - cooldownRemaining) / cooldownDuration) * 100))
          : 0}
      />
    </div>
  );
}
