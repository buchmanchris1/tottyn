import { createHash } from "node:crypto";
import { baseUrl, pinnedRequest } from "./server-diagnostics.ts";
import { emailPattern } from "./mail-leads.ts";

export const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
type Server = { id: string; api: string };
export function credentials(server: Server) {
  if (!uuid.test(server.id)) return;
  const prefix = "BMAILER_" + server.id.replaceAll("-", "").toUpperCase() + "_";
  const read = (key: string) => process.env[prefix + key];
  const submit = read("SUBMISSION_TOKEN"),
    diagnostic = read("DIAGNOSTIC_TOKEN");
  if (!server.api || baseUrl(read("BASE_URL")) !== server.api) return;
  const valid = (s?: string): s is string => !!s && /^[!-~]{16,2048}$/.test(s);
  if (submit === diagnostic) return;
  if (!valid(submit) || !valid(diagnostic)) {
    return {
      submit: valid(submit) ? submit : undefined,
      diagnostic: valid(diagnostic) ? diagnostic : undefined,
      stamp: undefined,
    };
  }
  return {
    submit,
    diagnostic,
    stamp: hash(JSON.stringify([server.api, diagnostic, submit])),
  };
}
export type Scope = {
  sender: string;
  sender_name: string;
  recipient: string;
  scope_id: string;
  identity_id: string;
};
export function testPayload(scope: Scope) {
  if (
    ![scope.sender, scope.recipient].every(
      (s) => s.length <= 254 && emailPattern.test(s),
    ) ||
    !/^[A-Za-z0-9 ._-]{1,80}$/.test(scope.sender_name)
  )
    return;
  const name = scope.sender_name;
  const message = {
    fromName: name,
    fromEmail: scope.sender,
    to: scope.recipient,
    subject: name + " integration test",
    html: "<h2>" + name + "</h2><p>Authorized integration test.</p>",
  };
  const body = JSON.stringify(message);
  return { body, fingerprint: hash(body) };
}
const states = [
  "queued",
  "processing",
  "accepted",
  "delivered",
  "failed",
  "bounced",
  "cancelled",
] as const;
export type State = (typeof states)[number];
export type ProviderEvent = { status: State; timestamp: string };
const state = (value: unknown): value is State =>
  states.some((s) => s === value);
export const terminal = (s: State) => states.indexOf(s) >= 3;
export function advance(old: State, next: State) {
  return terminal(old) || states.indexOf(old) > states.indexOf(next)
    ? old
    : next;
}
export type Reply = {
  id: string;
  status: State;
  events: ProviderEvent[];
  created?: string;
  updated?: string;
  duplicate?: boolean;
};
export type Failure = { problem: string; rejected: boolean };

export async function provider(
  server: Server,
  action:
    | { key: string; scope: Scope; fingerprint: string; stamp: string }
    | { id: string },
): Promise<Reply | Failure> {
  const invalid = {
    problem: "Unrecognized provider response",
    rejected: false,
  };
  try {
    const send = "key" in action;
    if (!uuid.test(send ? action.key : action.id)) return invalid;
    const auth = credentials(server);
    if (!auth?.submit || (send && (!auth.stamp || auth.stamp !== action.stamp)))
      return { problem: "Credentials changed", rejected: true };
    const payload = send ? testPayload(action.scope) : undefined;
    if (send && (!payload || action.fingerprint !== payload.fingerprint))
      return { problem: "Invalid test payload", rejected: true };
    const res = await pinnedRequest(
      server.api,
      send ? "send" : `messages/${action.id}`,
      auth.submit,
      send && payload ? { key: action.key, body: payload.body } : undefined,
    );
    if (!res.ok || !res.body) {
      const denied = [401, 403].includes(res.code);
      const rejected = denied || [400, 422].includes(res.code);
      return {
        problem: denied
          ? "Authentication failed"
          : rejected
            ? "Provider rejected the test"
            : res.code === 409
              ? "Idempotency conflict"
              : "Provider temporarily unavailable",
        rejected,
      };
    }
    const data = JSON.parse(res.body);
    if (
      typeof data?.id !== "string" ||
      !uuid.test(data.id) ||
      !state(data.status)
    )
      return invalid;
    const id = data.id.toLowerCase();
    if (send) {
      if (data.duplicate !== (res.code === 200)) return invalid;
      return { id, status: data.status, duplicate: data.duplicate, events: [] };
    }
    if (
      id !== action.id ||
      !Array.isArray(data.events) ||
      data.events.length > 256
    )
      return invalid;
    const instant = (raw: unknown) => {
      if (
        typeof raw !== "string" ||
        !/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(raw)
      )
        return;
      const iso = raw.replace(" ", "T") + ".000Z";
      if (new Date(iso).toISOString() === iso) return iso;
    };
    const created = instant(data.created_at),
      updated = instant(data.updated_at);
    if (!created || !updated || updated < created) return invalid;
    const events: ProviderEvent[] = [];
    for (const e of data.events) {
      const timestamp = instant(e?.created_at);
      if (
        !state(e?.event_type) ||
        !timestamp ||
        timestamp < created ||
        timestamp > updated ||
        (e.error_code != null &&
          typeof e.error_code !== "string" &&
          !Number.isInteger(e.error_code))
      )
        return invalid;
      events.push({ status: e.event_type, timestamp });
    }
    return { id, status: data.status, events, created, updated };
  } catch {
    return { problem: "Invalid or unavailable provider", rejected: false };
  }
}
