import { mailboxRequest } from "@/components/includes/developer/mail-infrastructure/data";
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

type MailLead = {
  version: string;
  recipient: string;
  fields: Record<string, string>;
};

export function useMailLead(enabled: boolean) {
  const [lead, setLead] = useState<MailLead | null>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    void mailboxRequest<{ lead: MailLead | null }>(
      "/lead",
      "GET",
      undefined,
      signal,
    )
      .then((result) => {
        if (!signal.aborted) setLead(result.lead);
      })
      .catch((error) => {
        if (signal.aborted) return;
        setFailed(true);
        toast.error(
          error instanceof Error
            ? error.message
            : "Could not load the leads pool.",
        );
      });
    return () => controller.abort();
  }, [enabled, revision]);

  function refreshLead() {
    setLead(undefined);
    setFailed(false);
    setRevision((value) => value + 1);
  }

  return { lead, failed, refreshLead };
}
