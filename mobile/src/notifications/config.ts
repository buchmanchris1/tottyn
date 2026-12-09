import {
  AndroidImportance, AndroidNotificationVisibility, setNotificationCategoryAsync,
  setNotificationChannelAsync, setNotificationHandler,
} from "expo-notifications";
import { Platform } from "react-native";

export const categories = {
  updates: { name: "Tottyn updates", importance: AndroidImportance.HIGH,
    sound: "default", vibrationPattern: [0, 150] },
  attention: { name: "Attention needed", importance: AndroidImportance.HIGH,
    sound: "default", vibrationPattern: [0, 200, 120, 200] },
};

export function configureNotifications() {
  if (Platform.OS === "android") {
    return Promise.all(Object.entries(categories).map(([id, options]) =>
      setNotificationChannelAsync(id, {
        ...options, enableVibrate: true, lightColor: "#465FFF",
        lockscreenVisibility: AndroidNotificationVisibility.PRIVATE,
      }),
    ));
  }
  return Promise.all(Object.keys(categories).map((id) => setNotificationCategoryAsync(id, [])));
}

setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});
