import * as Notifications from "expo-notifications";
import { Linking } from "react-native";
import { destinationUrl } from "../services/environment";

export async function openDashboard(destination?: unknown) {
  const url = destinationUrl(destination);
  if (!url) throw new Error("Dashboard URL unavailable");
  await Linking.openURL(url.href);
}

export function listenForNotificationTaps(onError: () => void) {
  let handled: string | undefined;
  const open = (response: Notifications.NotificationResponse) => {
    const request = response.notification.request;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || request.identifier === handled) return;
    handled = request.identifier;
    Notifications.clearLastNotificationResponse();
    void openDashboard(request.content.data?.destination).catch(onError);
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  const last = Notifications.getLastNotificationResponse();
  if (last) open(last);
  return () => subscription.remove();
}
