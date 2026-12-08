import type { ExpoConfig } from "expo/config";
import { existsSync } from "node:fs";

const associatedHost = process.env.EXPO_PUBLIC_MOBILE_LINK_ORIGIN;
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
if (profile && environment !== "development" && !associatedHost) {
  throw new Error("Set the verified mobile link origin for preview and production.");
}
if (profile && process.env.EAS_BUILD_PLATFORM === "android" && !existsSync(firebaseConfig)) {
  throw new Error("Supply the Android google-services.json through GOOGLE_SERVICES_JSON.");
}
for (const value of [process.env.EXPO_PUBLIC_API_URL, process.env.EXPO_PUBLIC_DASHBOARD_URL, associatedHost]) {
  if (!value) continue;
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || (url.protocol !== "https:" &&
      (environment !== "development" || url.protocol !== "http:" || value === associatedHost))) {
    throw new Error("Tottyn requires HTTPS URLs outside local development.");
  }
}

const linkHost = associatedHost ? new URL(associatedHost).hostname : undefined;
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
    ...(linkHost && { associatedDomains: ["applinks:" + linkHost] }),
  },
  android: {
    package: identifier,
    ...(existsSync(firebaseConfig) && { googleServicesFile: firebaseConfig }),
    adaptiveIcon: {
      foregroundImage: "./assets/adaptive-icon.png",
      monochromeImage: "./assets/adaptive-icon.png",
      backgroundColor: brand,
    },
    ...(linkHost && {
      intentFilters: [{
        action: "VIEW", autoVerify: true, category: ["BROWSABLE", "DEFAULT"],
        data: [{ scheme: "https", host: linkHost, path: "/mobile/provision" }],
      }],
    }),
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
