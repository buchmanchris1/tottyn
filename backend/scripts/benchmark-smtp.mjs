import net from "node:net";
import nodemailer from "nodemailer";
import { performance } from "node:perf_hooks";

// Loopback-only fake SMTP endpoint. Recipients use the reserved .invalid TLD;
// the benchmark has no code path that can contact a public mail server.
const stages = { greeting: 20, ehlo: 20, auth: 15, envelope: 10, data: 30 };
const serverStats = [];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const smtp = net.createServer((socket) => {
  const stat = { connectedAt: performance.now(), greetingMs: 0, ehloMs: [], authMs: [], envelopeMs: [], dataMs: [] };
  serverStats.push(stat);
  socket.setEncoding("utf8");
  let buffer = "";
  let data = false;
  const respond = async (text, delay = 0) => { if (delay) await wait(delay); socket.write(`${text}\r\n`); };
  void respond("220 localhost controlled benchmark", stages.greeting).then(() => { stat.greetingMs = stages.greeting; });
  socket.on("data", (chunk) => {
    buffer += chunk;
    while (buffer.includes("\r\n")) {
      const at = buffer.indexOf("\r\n");
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 2);
      if (data) {
        if (line === ".") {
          data = false;
          const start = performance.now();
          void respond("250 2.0.0 accepted by controlled SMTP", stages.data).then(() => {
            stat.dataMs.push(performance.now() - start);
          });
        }
        continue;
      }
      const command = line.split(" ")[0].toUpperCase();
      if (command === "EHLO" || command === "HELO") {
        const started = performance.now();
        void respond("250-localhost\r\n250 AUTH PLAIN", stages.ehlo).then(() => { stat.ehloMs.push(performance.now() - started); });
      } else if (command === "AUTH") {
        const started = performance.now();
        void respond("235 2.7.0 authenticated", stages.auth).then(() => { stat.authMs.push(performance.now() - started); });
      } else if (command === "MAIL" || command === "RCPT") {
        const started = performance.now();
        void respond("250 2.1.0 ok", stages.envelope).then(() => { stat.envelopeMs.push(performance.now() - started); });
      } else if (command === "DATA") {
        data = true;
        void respond("354 end with <CRLF>.<CRLF>");
      } else if (command === "RSET") void respond("250 reset");
      else if (command === "QUIT") { void respond("221 bye").finally(() => socket.end()); }
      else void respond("250 ok");
    }
  });
});

await new Promise((resolve, reject) => {
  smtp.once("error", reject);
  smtp.listen(0, "127.0.0.1", resolve);
});
const { port } = smtp.address();
const makeTransport = (pool) => nodemailer.createTransport({
  host: "127.0.0.1", port, secure: false, ignoreTLS: true, tls: { rejectUnauthorized: false },
  auth: { user: "benchmark", pass: "not-a-real-secret" },
  pool, maxConnections: 1, maxMessages: 100,
  connectionTimeout: 2000, greetingTimeout: 2000, socketTimeout: 5000,
});

async function run(label, pooled) {
  const beforeConnections = serverStats.length;
  const timings = [];
  const shared = makeTransport(pooled);
  for (let i = 1; i <= 4; i++) {
    const started = performance.now();
    const info = await shared.sendMail({
      from: "Tottyn benchmark <sender@example.invalid>",
      to: `recipient-${i}@example.invalid`,
      subject: `Controlled SMTP benchmark ${i}`,
      text: "Local SMTP transport benchmark; no external delivery.",
    });
    if (!info.accepted?.length) throw new Error(`Message ${i} was not accepted by the fake SMTP server.`);
    timings.push({ email: i, accepted: true, totalMs: Math.round(performance.now() - started) });
  }
  shared.close();
  const connections = serverStats.length - beforeConnections;
  return { mode: label, timings, connections, totalMs: timings.reduce((sum, item) => sum + item.totalMs, 0) };
}

try {
  // The first case models the previous per-message transport creation pattern;
  // the second keeps one SMTP connection for this mailbox.
  const freshTransportResults = [];
  for (let i = 1; i <= 4; i++) {
    const transport = makeTransport(false);
    const start = performance.now();
    const info = await transport.sendMail({ from: "Tottyn benchmark <sender@example.invalid>", to: `recipient-${i}@example.invalid`, subject: `Fresh transport ${i}`, text: "Loopback-only." });
    if (!info.accepted?.length) throw new Error("Fresh transport message was not accepted.");
    freshTransportResults.push({ email: i, accepted: true, totalMs: Math.round(performance.now() - start) });
    transport.close();
  }
  const freshConnections = serverStats.length;
  const pooled = await run("pooled mailbox connection", true);
  const freshTotal = freshTransportResults.reduce((sum, item) => sum + item.totalMs, 0);
  const pooledTotal = pooled.timings.reduce((sum, item) => sum + item.totalMs, 0);
  const pooledStages = serverStats.slice(freshConnections).map(({ greetingMs, ehloMs, authMs, envelopeMs, dataMs }) => {
    const perMessage = pooled.timings.map((item, index) => ({
      email: item.email,
      envelopeMs: Math.round((envelopeMs[index * 2] ?? 0) + (envelopeMs[index * 2 + 1] ?? 0)),
      dataAcceptanceMs: Math.round(dataMs[index] ?? 0),
    }));
    return { connectionSetupMs: { greeting: Math.round(greetingMs), ehlo: ehloMs.map(Math.round), authentication: authMs.map(Math.round) }, perMessage };
  });
  console.log(JSON.stringify({
    environment: "local fake SMTP on 127.0.0.1; reserved .invalid recipients; no network delivery",
    configuredServerDelayMs: stages,
    freshTransport: { timings: freshTransportResults, connections: freshConnections, totalMs: freshTotal },
    pooledTransport: pooled,
    improvementMs: freshTotal - pooledTotal,
    improvementPercent: freshTotal ? Math.round((freshTotal - pooledTotal) / freshTotal * 1000) / 10 : 0,
    pooledServerConnectionStages: pooledStages,
  }, null, 2));
} finally {
  await new Promise((resolve) => smtp.close(resolve));
}
