import * as Notifications from "expo-notifications";
import * as Application from "expo-application";
import { useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import { apiUrl, provisioningCode } from "../services/environment";
import { credentialStore, DeviceApiError, registerDevice, updateDevice } from "../services/device-api";
import { configureNotifications } from "./config";

export type Status = "Connecting" | "Enabled" | "Disabled" | "Not Connected" | "Offline" | "Unavailable";
type Connection = { status: Status; description: string; action?: "enable" | "settings" | "retry" };

const connecting: Connection = { status: "Connecting", description: "Checking this device…" };
const enabled: Connection = { status: "Enabled", description: "You're connected to Tottyn." };
const disconnected: Connection = {
  status: "Not Connected", description: "Open a device link from your Tottyn administrator.", action: "retry",
};

function permissionGranted(permissions: Notifications.NotificationPermissionsStatus) {
  return Platform.OS === "ios"
    ? permissions.ios?.status === Notifications.IosAuthorizationStatus.AUTHORIZED
    : permissions.granted;
}

async function getNativeToken() {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      Notifications.getDevicePushTokenAsync(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Native push token timed out")), 12000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export function useDeviceRegistration() {
  const [connection, setConnection] = useState(connecting);
  const refresh = useRef<(requestPermission?: boolean) => void>(() => undefined);

  useEffect(() => {
    let mounted = true;
    let code: string | null = null;
    let queue = Promise.resolve();
    let pending = false;
    let requestPermission = false;
    let rotatedToken: string | undefined;

    const show = (next: Connection) => { if (mounted) setConnection(next); };

    async function synchronize(prompt: boolean) {
      if (!apiUrl || !Application.applicationId || !/^com\.tottyn\.companion$/.test(Application.applicationId)) {
        show({ status: "Unavailable", description: "Use a configured Tottyn native build." });
        return;
      }
      show(connecting);
      const activeCode = code;
      let credential: string | null = null;
      try {
        credential = await credentialStore.get();
        if (!credential && !activeCode) {
          show(disconnected);
          return;
        }
        await configureNotifications();
        let permissions = await Notifications.getPermissionsAsync();
        if (prompt && permissions.canAskAgain && !permissionGranted(permissions)) {
          permissions = await Notifications.requestPermissionsAsync();
        }
        if (!permissionGranted(permissions)) {
          if (credential) {
            try {
              await updateDevice(credential, Platform.OS as "android" | "ios", null);
            } catch (error) {
              if (error instanceof DeviceApiError && error.status === 401) await credentialStore.clear();
            }
          }
          show({
            status: "Disabled", description: "Allow notifications to receive Tottyn alerts.",
            action: permissions.canAskAgain ? "enable" : "settings",
          });
          return;
        }

        const token = rotatedToken ?? (await getNativeToken()).data;
        rotatedToken = undefined;
        if (typeof token !== "string") throw new Error("Native push token is unavailable");
        const platform = Platform.OS as "android" | "ios";
        if (credential) {
          await updateDevice(credential, platform, token);
          if (code === activeCode) code = null;
        }
        else if (activeCode) {
          await registerDevice(activeCode, platform, token);
          if (code === activeCode) code = null;
        }
        show(enabled);
      } catch (error) {
        if (error instanceof DeviceApiError && error.status === 401) {
          if (credential) {
            await credentialStore.clear();
            if (code) {
              schedule();
              return;
            }
          }
          if (code === activeCode) code = null;
          show({ ...disconnected, description: "This device link or registration is no longer active. Ask your administrator for a new link." });
          return;
        }
        if (error instanceof DeviceApiError && error.status === 409) {
          show({ ...disconnected, description: "Ask your administrator to revoke the old registration and send a new link." });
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
        if (mounted) await synchronize(shouldPrompt);
      }).catch(() => show({ status: "Unavailable", description: "I couldn't restore this device.", action: "retry" }));
    }

    function acceptLink(url: string | null) {
      if (!url) return;
      const next = provisioningCode(url);
      if (next) {
        code = next;
        schedule(true);
      }
    }

    refresh.current = schedule;
    const links = Linking.addEventListener("url", ({ url }) => acceptLink(url));
    const foreground = AppState.addEventListener("change", (state) => { if (state === "active") schedule(); });
    const tokens = Notifications.addPushTokenListener(({ data }) => {
      if (typeof data !== "string") return;
      rotatedToken = data;
      schedule();
    });
    void Linking.getInitialURL().then(acceptLink).catch(() => undefined).finally(() => schedule());
    return () => {
      mounted = false;
      links.remove();
      foreground.remove();
      tokens.remove();
    };
  }, []);

  return { connection, refresh: (prompt = false) => refresh.current(prompt) };
}
