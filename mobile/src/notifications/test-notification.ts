import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { configureNotifications } from "./config";

export async function sendTestNotification() {
  await configureNotifications();
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;
  await Notifications.scheduleNotificationAsync({
    content: { title: "TOTTYN", body: "Your test notification arrived.", sound: "default", data: { localTest: true } },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 10,
      ...(Platform.OS === "android" ? { channelId: "updates" } : {}),
    },
  });
  return true;
}
