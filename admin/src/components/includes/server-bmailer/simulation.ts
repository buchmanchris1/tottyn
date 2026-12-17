// This module has no network, storage, transport or production data dependencies.
export const stages = [
  "queued",
  "processing",
  "accepted",
  "delivered",
  "failed",
  "bounced",
  "unsubscribed",
  "cancelled",
] as const;
export type Stage = (typeof stages)[number];
export type Counts = Record<Stage, number>;
export type Phase = "draft" | "running" | "paused" | "completed" | "cancelled";
export type Simulation = {
  phase: Phase;
  rows: Stage[];
  retrying: boolean;
};
export type Command =
  "start" | "pause" | "resume" | "cancel" | "reset" | "tick" | "retry";

const leads = [
  { serial: "SIM-1001", name: "Avery Demo", aliases: ["avery", "team"] },
  { serial: "SIM-1002", name: "Casey Sample", aliases: ["team", "casey"] },
  { serial: "SIM-1003", name: "Riley Example", aliases: ["riley", "office"] },
  { serial: "SIM-1004", name: "Sam Demo", aliases: ["sam", "blocked"] },
];
const addresses = leads.flatMap(({ serial, name, aliases }) =>
  aliases.map((alias) => ({ serial, name, email: alias + "@example.invalid" })),
);
const unique = addresses.filter(
  ({ email }, i) => addresses.findIndex((row) => row.email === email) === i,
);
export const fictional = unique.filter(
  (row) => row.email !== "blocked@example.invalid",
);
export const samplePool = {
  leads: leads.length,
  uniqueAddresses: unique.length,
  recipients: fictional.length,
  suppressed: unique.length - fictional.length,
  unauthorized: 0,
};
export const draft: Simulation = {
  phase: "draft",
  rows: [],
  retrying: false,
};

// Acceptance is a handoff. A separate event is needed to simulate receipt.
const outcomes: Stage[] = [
  "delivered",
  "accepted",
  "failed",
  "bounced",
  "unsubscribed",
  "delivered",
];

export function simulate(
  state: Simulation,
  command: Command,
  target = fictional.length,
): Simulation {
  if (command === "reset") return draft;
  if (
    command === "start" &&
    state.phase === "draft" &&
    Number.isInteger(target) &&
    target > 0 &&
    target <= fictional.length
  )
    return {
      phase: "running",
      rows: Array<Stage>(target).fill("queued"),
      retrying: false,
    };
  if (command === "pause" && state.phase === "running")
    return { ...state, phase: "paused" };
  if (command === "resume" && state.phase === "paused")
    return { ...state, phase: "running" };
  if (
    command === "cancel" &&
    (state.phase === "running" || state.phase === "paused")
  )
    return {
      ...state,
      phase: "cancelled",
      rows: state.rows.map((s) =>
        s === "queued" || s === "processing" ? "cancelled" : s,
      ),
    };
  if (
    command === "retry" &&
    state.phase === "completed" &&
    state.rows.includes("failed")
  )
    return {
      ...state,
      phase: "running",
      retrying: true,
      rows: state.rows.map((s) => (s === "failed" ? "queued" : s)),
    };
  if (command !== "tick" || state.phase !== "running") return state;
  const rows = [...state.rows];
  const index = rows.findIndex(
    (s, i) =>
      s === "queued" ||
      s === "processing" ||
      (s === "accepted" && outcomes[i] !== "accepted"),
  );
  if (index === -1) return { ...state, phase: "completed" };
  const result = outcomes[index];
  if (rows[index] === "queued") rows[index] = "processing";
  else if (rows[index] === "processing")
    rows[index] =
      result === "failed" && !state.retrying ? "failed" : "accepted";
  else rows[index] = result === "failed" ? "delivered" : result;
  return { ...state, rows };
}

export function countStages(rows: Stage[]) {
  return Object.fromEntries(
    stages.map((stage) => [stage, rows.filter((s) => s === stage).length]),
  ) as Counts;
}
