import { isRunningInExpoGo } from "expo";
import type * as Notifications from "expo-notifications";
import * as Application from "expo-application";
import { useEffect, useRef, useState } from "react";
import { AppState, Platform } from "react-native";
import { apiUrl } from "../services/environment";
import { credentialStore, DeviceApiError, updateDevice } from "../services/device-api";

export type Status = "Connecting" | "Enabled" | "Pending Approval" | "Disabled" | "Not Connected" | "Offline" | "Unavailable" | "Expo Go Preview";
type Connection = { status: Status; description: string; action?: "enable" | "settings" | "retry" | "preview" };

const connecting: Connection = { status: "Connecting", description: "Checking this device…" };
const enabled: Connection = { status: "Enabled", description: "You're connected to Tottyn." };

function permissionGranted(permissions: Notifications.NotificationPermissionsStatus, notifications: typeof Notifications) {
  return Platform.OS === "ios"
    ? permissions.ios?.status === notifications.IosAuthorizationStatus.AUTHORIZED
    : permissions.granted;
}

async function getNativeToken(notifications: typeof Notifications) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      notifications.getDevicePushTokenAsync(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Native push token timed out")), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function useDeviceRegistration() {
  const [connection, setConnection] = useState<Connection>(() => isRunningInExpoGo() ? {
    status: "Expo Go Preview",
    description: "Try a local test notification. Remote alerts are available in the standalone app.",
    action: "preview",
  } : connecting);
  const refresh = useRef<(requestPermission?: boolean) => void>(() => undefined);

  useEffect(() => {
    if (isRunningInExpoGo()) {
      refresh.current = () => {
        void import("./local-preview").then(({ sendLocalPreview }) => sendLocalPreview()).then((description) => {
          setConnection((state) => ({ ...state, description }));
        }).catch(() => {
          setConnection((state) => ({ ...state, description: "Local notification preview is unavailable on this device." }));
        });
      };
      return;
    }
    let mounted = true;
    let queue = Promise.resolve();
    let pending = false;
    let requestPermission = false;
    let rotatedToken: string | undefined;
    let tokens: { remove(): void } | undefined;
    const show = (next: Connection) => { if (mounted) setConnection(next); };

    async function synchronize(prompt: boolean) {
      if (!apiUrl || Application.applicationId !== "com.tottyn.companion") {
        show({ status: "Unavailable", description: "Use a configured Tottyn native build." });
        return;
      }
      show(connecting);
      try {
        const platform = Platform.OS as "android" | "ios";
        const notifications = await import("expo-notifications");
        const { configureNotifications } = await import("./config");
        await configureNotifications();
        let permissions = await notifications.getPermissionsAsync();
        const firstPrompt = !await credentialStore.hasRequestedPermission();
        if ((prompt || firstPrompt) && permissions.canAskAgain && !permissionGranted(permissions, notifications)) {
          await credentialStore.recordPermissionRequest();
          permissions = await notifications.requestPermissionsAsync();
        }
        if (!permissionGranted(permissions, notifications)) {
          const credential = await credentialStore.get();
          if (credential) await updateDevice(credential, platform, null).catch(() => undefined);
          show({
            status: "Disabled", description: "Allow notifications to receive Tottyn alerts.",
            action: permissions.canAskAgain ? "enable" : "settings",
          });
          return;
        }

        const token = rotatedToken ?? (await getNativeToken(notifications)).data;
        rotatedToken = undefined;
        if (typeof token !== "string") throw new Error("Native push token is unavailable");
        const credential = await credentialStore.getOrCreate();
        const device = await updateDevice(credential, platform, token);
        show(device.status === "approved" ? enabled : {
          status: "Pending Approval",
          description: `Share device code ${device.id.slice(-8).toUpperCase()} with your Tottyn administrator. Check again after approval.`,
          action: "retry",
        });
      } catch (error) {
        if (error instanceof DeviceApiError && [401, 403, 409].includes(error.status)) {
          show({
            status: "Not Connected",
            description: error.status === 409 ? "Ask your administrator to revoke the previous device entry, then try again."
              : "This device registration is inactive. Contact your Tottyn administrator.",
            action: "retry",
          });
          return;
        }
        const offline = error instanceof DeviceApiError && error.status === 0;
        show({
          status: offline ? "Offline" : "Unavailable",
          description: offline ? "I couldn't reach Tottyn. Check your connection and try again."
            : "I couldn't connect this device. Please try again.",
          action: "retry",
        });
      }
    }

    function schedule(prompt = false) {
      requestPermission ||= prompt;
      if (!mounted || pending) return;
      pending = true;
      queue = queue.then(async () => {
        pending = false;
        const shouldPrompt = requestPermission;
        requestPermission = false;
        if (mounted && AppState.currentState !== "background") await synchronize(shouldPrompt);
      }).catch(() => show({ status: "Unavailable", description: "I couldn't restore this device.", action: "retry" }));
    }

    refresh.current = schedule;
    const foreground = AppState.addEventListener("change", (state) => { if (state === "active") schedule(); });
    void import("expo-notifications").then((notifications) => {
      if (!mounted) return;
      tokens = notifications.addPushTokenListener(({ data }) => {
        if (typeof data !== "string") return;
        rotatedToken = data;
        schedule();
      });
    }).catch(() => undefined);
    schedule();

    return () => {
      mounted = false;
      foreground.remove();
      tokens?.remove();
    };
  }, []);

  return { connection, refresh: (prompt = false) => refresh.current(prompt) };
}
