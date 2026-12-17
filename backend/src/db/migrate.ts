import { readFile } from "node:fs/promises";
import { postgres } from "../services/connections.ts";

try {
  for (const file of ["auth.sql", "scraper.sql", "notifications.sql", "mobile-push.sql", "mailboxes.sql", "server-apis.sql", "mail-profiles.sql", "bulk-mailing.sql", "dashboard.sql"]) {
    await postgres.query(await readFile(new URL(file, import.meta.url), "utf8"));
  }
  console.log("Database schemas are ready.");
} catch (error) {
  const code = error instanceof Error && "code" in error ? String(error.code) : "unknown";
  console.error(`Database migration failed. Check database connectivity and schema permissions (code: ${code}).`);
  process.exitCode = 1;
} finally {
  await postgres.end();
}
