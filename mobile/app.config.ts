import type { ExpoConfig } from "expo/config";
import { existsSync, readFileSync } from "node:fs";
import { isIP } from "node:net";

const firebaseConfig = process.env.GOOGLE_SERVICES_JSON || "./google-services.json";
const identifier = "com.tottyn.companion";
const brand = "#465FFF";
const icon = "./assets/icon.png";
const environment = process.env.EXPO_PUBLIC_MOBILE_ENVIRONMENT;
const profile = process.env.EAS_BUILD_PROFILE;

if (profile === "production" && (!process.env.EXPO_PUBLIC_API_URL || !process.env.EXPO_PUBLIC_DASHBOARD_URL)) {
  throw new Error("Set the mobile environment, API URL and dashboard URL in the EAS environment.");
}
if (profile && profile !== environment) {
  throw new Error("The EAS build profile must match EXPO_PUBLIC_MOBILE_ENVIRONMENT.");
}
if (profile && !existsSync(firebaseConfig)) {
  throw new Error("Supply the Android Firebase client configuration through GOOGLE_SERVICES_JSON.");
}
if (profile) {
  const config: { project_info?: { project_id?: string }; client?: {
    client_info?: { android_client_info?: { package_name?: string } };
  }[] } = JSON.parse(readFileSync(firebaseConfig, "utf8"));
  if (config.project_info?.project_id !== "tottyn-da054" ||
      !config.client?.some((client) => client.client_info?.android_client_info?.package_name === identifier)) {
    throw new Error("The Firebase client file must match Tottyn's Firebase project and Android package.");
  }
}
for (const [target, value] of [
  ["api", process.env.EXPO_PUBLIC_API_URL],
  ["dashboard", process.env.EXPO_PUBLIC_DASHBOARD_URL],
] as const) {
  if (environment === "notification-test" && target === "api") continue;
  if (!value) continue;
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || (url.protocol !== "https:" &&
      (!(environment === "development" || (environment === "notification-test" && target === "dashboard")) ||
        url.protocol !== "http:"))) {
    throw new Error("Tottyn requires HTTPS URLs outside local development.");
  }
  if (profile === "production" && (!url.hostname.includes(".") || isIP(url.hostname) ||
      /(^|\.)(localhost|local|internal|test|invalid|example)\.?$/i.test(url.hostname))) {
    throw new Error("EAS production builds require public HTTPS origins.");
  }
}

const versionCode = Number(process.env.ANDROID_VERSION_CODE || 1);
const config: ExpoConfig = {
  name: "TOTTYN",
  owner: "syeddhassannaali",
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
      image: "./assets/splash.png", imageWidth: 272, backgroundColor: "#f9fafb",
      dark: { image: "./assets/splash-dark.png", backgroundColor: "#101828" },
    }],
    "expo-font",
  ],
  extra: { eas: { projectId: process.env.EAS_PROJECT_ID || "9351ff4e-044e-4e39-a8df-6048cee4445f" } },
};
export default config;
