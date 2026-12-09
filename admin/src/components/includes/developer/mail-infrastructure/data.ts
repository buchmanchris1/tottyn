export type Mailbox = {
  id: string; provider: string; name: string; email: string; host: string;
  port: number; username: string;
  status: "queued" | "sending" | "passed" | "failed" | null;
  testMessage: string | null;
};

export type MailboxSettings = { dailyLimit: number; cooldownMin: number; cooldownMax: number };
export type MailboxData = { accounts: Mailbox[]; settings: MailboxSettings };

export class MailboxError extends Error {
  constructor(message: string, readonly fields: string[] = []) { super(message); }
}

export async function mailboxRequest<T = void>(path = "", method = "GET", body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/mailboxes" + path, {
    method, cache: "no-store", signal,
    ...(body && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  if (response.status === 204 || response.status === 202) return undefined as T;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new MailboxError(data?.error?.message ?? "The mailbox request failed.", data?.error?.fields);
  return data;
}
