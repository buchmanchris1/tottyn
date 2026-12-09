import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { configureNotifications } from "./config";

export async function sendLocalPreview() {
  await configureNotifications();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return "Allow Expo Go notifications in device settings to try a local test.";
  await Notifications.scheduleNotificationAsync({
    content: { title: "Tottyn preview", body: "This is a local test notification.", sound: "default" },
    trigger: Platform.OS === "android" ? { channelId: "updates" } : null,
  });
  return "Local test sent. Remote alerts are available in the standalone app.";
}
