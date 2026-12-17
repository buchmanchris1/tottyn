import assert from "node:assert/strict";
import { Resolver } from "node:dns/promises";
import { test } from "node:test";
import nodemailer from "nodemailer";
import { closeMailboxTransports, encryptMailboxPassword, sendMailboxMail } from "../src/services/mailboxes.ts";

test("SMTP failures preserve retry safety and redact provider replies", async t => {
  t.mock.method(Resolver.prototype, "resolve4", async () => ["1.1.1.1"]);
  t.mock.method(Resolver.prototype, "resolve6", async () => []);
  let failure;
  t.mock.method(nodemailer, "createTransport", () => ({
    close() {},
    async sendMail() { throw failure; },
  }));
  t.after(closeMailboxTransports);
  const account = { id: "test", host: "smtp.example.org", email: "sender@example.org",
    recipient: "recipient@example.org", secret: encryptMailboxPassword("dummy") };
  for (const [command, responseCode, code, disposition, pattern, reply] of [
    ["RCPT TO", 450, "EENVELOPE", "transient", /450.*recipient/],
    ["MAIL FROM", 451, "EENVELOPE", "transient", /451.*sender/],
    ["MAIL FROM", 553, "EENVELOPE", "permanent", /553.*sender/],
    ["RCPT TO", 550, "EENVELOPE", "permanent", /550 5\.1\.1.*recipient/, "5.1.1"],
    ["DATA", 550, "EMESSAGE", "permanent", /550 5\.4\.6.*routing loop/, "5.4.6 Routing loop detected"],
    ["DATA", 550, "EMESSAGE", "permanent", /550 5\.4\.6.*unusual sending activity/, "5.4.6 Unusual sending activity detected"],
    ["DATA", 550, "EMESSAGE", "permanent", /550 5\.4\.6 rejected the message/, "5.4.6"],
    ["DATA", 554, "EMESSAGE", "permanent", /554.*message/],
    ["DATA", undefined, "ESOCKET", "unknown", /unknown/],
  ]) {
    failure = Object.assign(new Error("private"), { command, responseCode, code,
      response: reply ? `${responseCode} ${reply} private` : undefined });
    await assert.rejects(sendMailboxMail(account), error => {
      assert.equal(error.disposition, disposition);
      assert.equal(error.smtpCode, responseCode);
      assert.match(error.message, pattern);
      assert.doesNotMatch(error.message, /private|content, size|provider policies/);
      return true;
    });
  }
});
