import assert from "node:assert/strict";
import test from "node:test";
import {
  countStages,
  draft,
  fictional,
  samplePool,
  simulate,
} from "../src/components/includes/server-bmailer/simulation.ts";

test("simulation fixtures deduplicate multiple addresses and exclude blocked addresses", () => {
  assert.equal(samplePool.leads, 4);
  assert.equal(samplePool.uniqueAddresses, 7);
  assert.equal(new Set(fictional.map((row) => row.email)).size, 6);
  assert.ok(
    fictional.every(
      (row) =>
        row.email.endsWith("@example.invalid") && row.serial.startsWith("SIM-"),
    ),
  );
  assert.equal(fictional.filter((row) => row.serial === "SIM-1001").length, 2);
  assert.ok(!fictional.some((row) => row.email.startsWith("blocked@")));
  assert.equal(simulate(draft, "start", 7), draft);
});

test("interrupt, resume, cancel and reset never replace accepted results or duplicate a start", () => {
  const started = simulate(draft, "start", 3);
  assert.equal(simulate(started, "start"), started);
  const processing = simulate(started, "tick");
  assert.equal(processing.rows[0], "processing");
  const paused = simulate(processing, "pause");
  assert.equal(simulate(paused, "tick"), paused);
  const accepted = simulate(simulate(paused, "resume"), "tick");
  assert.deepEqual(accepted.rows, ["accepted", "queued", "queued"]);
  assert.equal(countStages(accepted.rows).delivered, 0);
  const cancelled = simulate(accepted, "cancel");
  assert.deepEqual(cancelled.rows, ["accepted", "cancelled", "cancelled"]);
  assert.equal(simulate(cancelled, "tick"), cancelled);
  assert.equal(simulate(cancelled, "reset"), draft);
  assert.equal(simulate(draft, "tick"), draft);
  assert.equal(countStages(simulate(processing, "cancel").rows).cancelled, 3);
});

test("simulation finishes with distinct handoff and receipt states and retries failures only", () => {
  const finish = (state) => {
    for (let i = 0; i < 30 && state.phase === "running"; i++)
      state = simulate(state, "tick");
    assert.equal(state.phase, "completed");
    return state;
  };
  const completed = finish(simulate(draft, "start"));
  assert.deepEqual(countStages(completed.rows), {
    queued: 0,
    processing: 0,
    accepted: 1,
    delivered: 2,
    failed: 1,
    bounced: 1,
    unsubscribed: 1,
    cancelled: 0,
  });
  const retried = finish(simulate(completed, "retry"));
  assert.equal(countStages(retried.rows).delivered, 3);
  assert.equal(countStages(retried.rows).failed, 0);
  assert.equal(simulate(retried, "retry"), retried);
});
