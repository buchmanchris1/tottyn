import { postgres } from "../src/services/connections.ts";
import { closeMailboxTransports, verifyMailboxConnection } from "../src/services/mailboxes.ts";

// Authenticate without submitting a message or modifying the queue.
try {
  const { rows } = await postgres.query(`SELECT id,email,host,port,username,secret,revision
    FROM tottyn_mail.accounts ORDER BY id`);
  console.log({ mailboxes: rows.length });
  if (!rows.length) process.exitCode = 1;
  for (const [index, account] of rows.entries()) {
    const summary = { mailbox: index + 1, port: account.port,
      senderMatchesLogin: account.email.toLowerCase() === account.username.toLowerCase() };
    try {
      await verifyMailboxConnection(account);
      console.log({ ...summary, smtpVerified: true });
    } catch (error) {
      console.error({ ...summary, smtpVerified: false, code: error.code, status: error.responseCode });
      process.exitCode = 1;
    }
  }
} catch (error) {
  console.error("Mailbox lookup failed", error.code);
  process.exitCode = 1;
} finally {
  closeMailboxTransports();
  await postgres.end();
}
