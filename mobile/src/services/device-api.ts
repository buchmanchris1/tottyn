import * as SecureStore from "expo-secure-store";
import { apiUrl } from "./environment";

const storeKey = "tottyn.device.credential";
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const credentialPattern = /^[a-f0-9]{64}$/;

export const credentialStore = {
  get: () => SecureStore.getItemAsync(storeKey, options),
  save: (value: string) => SecureStore.setItemAsync(storeKey, value, options),
  clear: () => SecureStore.deleteItemAsync(storeKey, options),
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

export async function registerDevice(code: string, platform: Platform, pushToken: string) {
  const registration = await request("/api/mobile/register", "POST", { code, platform, pushToken });
  if (typeof registration?.credential !== "string" || !credentialPattern.test(registration.credential)) {
    throw new DeviceApiError(502);
  }
  await credentialStore.save(registration.credential);
}

export async function updateDevice(credential: string, platform: Platform, pushToken: string | null) {
  await request("/api/mobile/registration", "PUT", { platform, pushToken }, credential);
}
