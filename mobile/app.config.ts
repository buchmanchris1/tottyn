import type { ExpoConfig } from "expo/config";
import { existsSync } from "node:fs";

// Expo and the standalone Node build share these release checks.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { requireReleaseOrigins, validateFirebase } = require("./release-config.cjs");
const firebaseConfig = process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
const identifier = "com.tottyn.companion";
const brand = "#465FFF";
const icon = "./assets/icon.png";
const environment = process.env.EXPO_PUBLIC_MOBILE_ENVIRONMENT;
const profile = process.env.EAS_BUILD_PROFILE;

if (profile && (!environment || !process.env.EXPO_PUBLIC_API_URL || !process.env.EXPO_PUBLIC_DASHBOARD_URL)) {
  throw new Error("Set the mobile environment, API URL and dashboard URL in the EAS environment.");
}
if (profile && profile !== environment) {
  throw new Error("The EAS build profile must match EXPO_PUBLIC_MOBILE_ENVIRONMENT.");
}
if (profile && profile !== "development") requireReleaseOrigins();
if (profile && process.env.EAS_BUILD_PLATFORM === "android") {
  validateFirebase(firebaseConfig);
}
for (const value of [process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_PUBLIC_DASHBOARD_URL]) {
  if (!value) continue;
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || (url.protocol !== "https:" &&
      (environment !== "development" || url.protocol !== "http:"))) {
    throw new Error("Tottyn requires HTTPS URLs outside local development.");
  }
}

const versionCode = Number(process.env.ANDROID_VERSION_CODE || 1);
const config: ExpoConfig = {
  name: "Tottyn",
  slug: "tottyn-companion",
  version: "1.0.0",
  scheme: "tottyn",
  orientation: "default",
  userInterfaceStyle: "automatic",
  icon,
  ios: {
    bundleIdentifier: identifier,
    icon,
    supportsTablet: true,
  },
  android: {
    package: identifier,
    versionCode,
    ...(existsSync(firebaseConfig) && { googleServicesFile: firebaseConfig }),
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      monochromeImage: "./assets/adaptive-icon.png",
      backgroundColor: brand,
    },
  },
  plugins: [
    ["expo-notifications", {
      icon: "./assets/notification-icon.png", color: brand,
      defaultChannel: "updates", enableBackgroundRemoteNotifications: false,
    }],
    ["expo-secure-store", { configureAndroidBackup: true, faceIDPermission: false }],
    ["expo-splash-screen", {
      image: "./assets/splash.png", imageWidth: 72, backgroundColor: "#f9fafb",
      dark: { backgroundColor: "#101828" },
    }],
    "expo-font",
  ],
  ...(process.env.EAS_PROJECT_ID && { extra: { eas: { projectId: process.env.EAS_PROJECT_ID } } }),
};
export default config;
