import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}

export function validNewPassword(value: unknown): value is string {
  return typeof value === "string" && Array.from(value).length >= 15 && value.length <= 256;
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + (await derive(password, salt)).toString("hex");
}

export async function verifyPassword(password: string, hash?: string) {
  const validHash = typeof hash === "string" && /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(hash);
  const [salt, digest] = (validHash ? hash : "0".repeat(32) + ":" + "0".repeat(128)).split(":");
  const matches = timingSafeEqual(await derive(password, salt), Buffer.from(digest, "hex"));
  return validHash && matches;
}
