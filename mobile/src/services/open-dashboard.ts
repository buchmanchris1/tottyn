import { Linking } from "react-native";
import { destinationUrl } from "./environment";

export async function openDashboard(destination?: unknown) {
  const url = destinationUrl(destination);
  if (!url) throw new Error("Dashboard URL unavailable");
  await Linking.openURL(url.href);
}
