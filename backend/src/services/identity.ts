export function cleanText(value: unknown, max: number) {
  return typeof value === "string" && value.trim().length <= max ? value.trim() : "";
}

export function normalizeUsername(value: unknown) {
  const username = cleanText(value, 64).toLowerCase();
  return /^[a-z0-9][a-z0-9_.-]{0,63}$/.test(username) ? username : "";
}

export function readProfile(value: Record<string, unknown>, invalid: string[] = []) {
  const firstName = cleanText(value.firstName, 100);
  const lastName = cleanText(value.lastName, 100);
  const email = cleanText(value.email, 254).toLowerCase();
  if (!firstName) invalid.push("firstName");
  if (!lastName) invalid.push("lastName");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid.push("email");
  if (invalid.length) return null;
  return { firstName, lastName, email };
}
