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

  useEffect(() => {
    const controller = new AbortController();
    void mailboxRequest<MailboxData>("", "GET", undefined, controller.signal).then(({ accounts, settings }) => {
      if (controller.signal.aborted) return;
      setLimit(accounts.length * settings.dailyLimit);
      setFailed(false);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [reload]);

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
      ) : <MailboxQuotaCard sent={0} limit={limit ?? 0} />}
      <MailCooldownCard progress={0} remainingSeconds={0} />
    </div>
  );
}
