import { postgres } from "../services/connections.ts";
import { normalizeUsername, readProfile } from "../services/identity.ts";
import { hashPassword, validNewPassword } from "../services/password.ts";

try {
  const username = normalizeUsername(process.env.ADMIN_USERNAME);
  const password = process.env.ADMIN_PASSWORD;
  const profile = readProfile({
    firstName: process.env.ADMIN_FIRST_NAME,
    lastName: process.env.ADMIN_LAST_NAME,
    email: process.env.ADMIN_EMAIL,
  });
  if (!username || !profile || !validNewPassword(password)) {
    throw new Error(
      "Provide valid ADMIN_USERNAME, ADMIN_FIRST_NAME, ADMIN_LAST_NAME, ADMIN_EMAIL and ADMIN_PASSWORD (15 to 256 characters).",
    );
  }
  const result = await postgres.query(
    `INSERT INTO tottyn_auth.users (username, first_name, last_name, email, role, password_hash)
     VALUES ($1, $2, $3, $4, 'Admin', $5) ON CONFLICT DO NOTHING RETURNING id`,
    [
      username,
      profile.firstName,
      profile.lastName,
      profile.email,
      await hashPassword(password),
    ],
  );
  if (!result.rowCount)
    throw new Error(
      "Username or email already exists. No account was changed.",
    );
  console.log("Admin account created.");
} catch (error) {
  console.error(
    error instanceof Error && !("code" in error)
      ? error.message
      : "Admin creation failed.",
  );
  process.exitCode = 1;
} finally {
  await postgres.end();
}
