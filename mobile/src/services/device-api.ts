import * as SecureStore from "expo-secure-store";
import { getRandomBytesAsync } from "expo-crypto";
import { apiUrl } from "./environment";

const storeKey = "tottyn.device.credential";
const permissionKey = "tottyn.device.permission-requested";
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
export const credentialStore = {
  get: () => SecureStore.getItemAsync(storeKey, options),
  hasRequestedPermission: () => SecureStore.getItemAsync(permissionKey, options),
  recordPermissionRequest: () => SecureStore.setItemAsync(permissionKey, "1", options),
  async getOrCreate() {
    const existing = await SecureStore.getItemAsync(storeKey, options);
    if (existing) return existing;
    const bytes = await getRandomBytesAsync(32);
    const credential = Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
    await SecureStore.setItemAsync(storeKey, credential, options);
    return credential;
  },
};

export class DeviceApiError extends Error {
  constructor(readonly status: number) {
    super("Device API request failed");
  }
}

async function request(path: string, method: string, body: object, credential?: string) {
  if (!apiUrl) throw new DeviceApiError(503);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(new URL(path, apiUrl).href, {
      method, signal: controller.signal, redirect: "error",
      headers: {
        "Content-Type": "application/json",
        ...(credential && { Authorization: "Bearer " + credential }),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new DeviceApiError(response.status);
    return response.status === 204 ? null : await response.json();
  } catch (error) {
    if (error instanceof DeviceApiError) throw error;
    throw new DeviceApiError(0);
  } finally {
    clearTimeout(timer);
  }
}

type Platform = "ios" | "android";

export async function updateDevice(credential: string, platform: Platform, pushToken: string | null):
  Promise<{ id: string; status: "approved" | "pending" }> {
  const registration = await request("/api/mobile/registration", "PUT", { platform, pushToken }, credential);
  if (typeof registration?.id !== "string" ||
      (registration.status !== "pending" && registration.status !== "approved")) throw new DeviceApiError(502);
  return registration;
}
