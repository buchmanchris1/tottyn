import * as Notifications from "expo-notifications";
import { openDashboard } from "../services/open-dashboard";

export function listenForNotificationTaps(onError: () => void) {
  let handled: string | undefined;
  const open = (response: Notifications.NotificationResponse) => {
    const request = response.notification.request;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER || request.identifier === handled) return;
    handled = request.identifier;
    Notifications.clearLastNotificationResponse();
    if (request.content.data?.localTest === true) return;
    void openDashboard(request.content.data?.destination).catch(onError);
  };
  const subscription = Notifications.addNotificationResponseReceivedListener(open);
  const last = Notifications.getLastNotificationResponse();
  if (last) open(last);
  return () => subscription.remove();
}
