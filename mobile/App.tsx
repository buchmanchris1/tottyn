import Ionicons from "@expo/vector-icons/Ionicons";
import { Outfit_400Regular } from "@expo-google-fonts/outfit/400Regular";
import { Outfit_600SemiBold } from "@expo-google-fonts/outfit/600SemiBold";
import { useFonts } from "expo-font";
import { isRunningInExpoGo } from "expo";
import { useEffect, useState } from "react";
import {
  ActivityIndicator, Image, Pressable, ScrollView, StatusBar,
  StyleSheet, Text, View, useColorScheme,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { openDashboard } from "./src/services/open-dashboard";
import { useDeviceRegistration } from "./src/notifications/registration";
import { dashboardUrl } from "./src/services/environment";
import { palettes } from "./src/theme/tokens";

const lightLogo = require("./assets/logo.png");
const darkLogo = require("./assets/logo-dark.png");

function HomeScreen() {
  const dark = useColorScheme() === "dark";
  const theme = dark ? palettes.dark : palettes.light;
  const { connection, allowed, refresh } = useDeviceRegistration();
  const [fontsLoaded, fontError] = useFonts({ Outfit_400Regular, Outfit_600SemiBold });
  const [browserError, setBrowserError] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testMessage, setTestMessage] = useState("");

  useEffect(() => {
    if (isRunningInExpoGo()) return;
    let active = true;
    let unsubscribe: (() => void) | undefined;
    void import("./src/notifications/handlers").then(({ listenForNotificationTaps }) => {
      if (active) unsubscribe = listenForNotificationTaps(() => setBrowserError(true));
    }).catch(() => undefined);
    return () => { active = false; unsubscribe?.(); };
  }, []);

  const regular = fontsLoaded ? { fontFamily: "Outfit_400Regular" } : undefined;
  const semibold = fontsLoaded ? { fontFamily: "Outfit_600SemiBold" } : { fontWeight: "600" as const };
  const color = {
    Connecting: theme.icon, Connected: theme.success, Disabled: theme.warning,
    "Pending Approval": theme.warning, "Notifications enabled": theme.success,
    "Not Connected": theme.muted, Offline: theme.warning, Unavailable: theme.error,
  }[connection.status];
  const statusBackground = connection.status === "Connected" || connection.status === "Notifications enabled"
    ? theme.successTint : "transparent";

  function open() {
    setBrowserError(false);
    void openDashboard().catch(() => setBrowserError(true));
  }

  async function testNotification() {
    setTesting(true);
    setTestMessage("");
    try {
      const { sendTestNotification } = await import("./src/notifications/test-notification");
      const scheduled = await sendTestNotification();
      setTestMessage(scheduled ? "Scheduled in 10 seconds. Go to your home screen or lock your phone."
        : "Allow notifications in device settings, then try again.");
      refresh();
    } catch {
      setTestMessage("Couldn't schedule the test notification. Try again.");
    } finally {
      setTesting(false);
    }
  }

  if (!fontsLoaded && !fontError) {
    return (
      <View style={[styles.launch, { backgroundColor: theme.background }]}>
        <StatusBar barStyle={dark ? "light-content" : "dark-content"} />
        <Image source={dark ? darkLogo : lightLogo} resizeMode="contain"
          style={styles.launchLogo} accessible accessibilityLabel="TOTTYN" />
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <StatusBar barStyle={dark ? "light-content" : "dark-content"} />
      <ScrollView contentContainerStyle={styles.page} bounces={false}>
        <View style={styles.content}>
          <View style={styles.branding}>
            <Image source={dark ? darkLogo : lightLogo} resizeMode="contain"
              style={styles.logo} accessible accessibilityLabel="Tottyn" />
            <Text style={[styles.description, regular, { color: theme.muted }]}>Notification companion</Text>
          </View>

          <View style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={styles.cardHeader}>
              <View style={[styles.icon, { backgroundColor: theme.tint }]}>
                <Ionicons name="notifications" size={22} color={theme.icon} accessible={false} />
              </View>
              <Text accessibilityRole="header" style={[styles.heading, semibold, { color: theme.text }]}>
                Notifications
              </Text>
            </View>
            <View accessibilityLiveRegion="polite" style={[styles.statusRow, { backgroundColor: statusBackground }]}>
              {connection.status === "Connecting"
                ? <ActivityIndicator size="small" color={color} />
                : <View style={[styles.dot, { backgroundColor: color }]} />}
              <Text style={[styles.status, semibold, { color }]}>{connection.status}</Text>
            </View>
            {connection.description && <Text style={[styles.description, regular, { color: theme.muted }]}>
              {connection.description}
            </Text>}
            <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: allowed }}
              accessibilityHint={allowed ? "Opens notification settings" : "Requests notification permission"}
              style={styles.permission} onPress={() => refresh(true)}>
              <View style={[styles.checkbox, { borderColor: allowed ? theme.brand : theme.muted,
                backgroundColor: allowed ? theme.brand : "transparent" }]}>
                {allowed && <Ionicons name="checkmark" size={16} color="#fff" accessible={false} />}
              </View>
              <Text style={[styles.label, semibold, { color: theme.text }]}>Allow notifications</Text>
            </Pressable>
            {connection.action && (
              <Pressable accessibilityRole="button"
                style={({ pressed }) => [styles.secondary, { borderColor: theme.border, opacity: pressed ? 0.72 : 1 }]}
                onPress={() => refresh()}>
                <Text style={[styles.label, semibold, { color: theme.text }]}>Try again</Text>
              </Pressable>
            )}
          </View>

          <Pressable accessibilityRole="button" disabled={!dashboardUrl}
            style={({ pressed }) => [styles.primary, {
              backgroundColor: theme.brand, opacity: !dashboardUrl ? 0.5 : pressed ? 0.82 : 1,
            }]}
            onPress={open}>
            <Text style={[styles.label, semibold, { color: "#fff" }]}>Open App</Text>
            <Ionicons name="open-outline" size={18} color="#fff" accessible={false} />
          </Pressable>
          {(browserError || !dashboardUrl) && (
            <Text accessibilityLiveRegion="polite" style={[styles.description, regular, { color: theme.error }]}>
              {dashboardUrl ? "I couldn't open the dashboard. Please try again." : "The dashboard URL is unavailable."}
            </Text>
          )}
          <Pressable accessibilityRole="button" accessibilityLabel="Test Notification"
            accessibilityState={{ busy: testing, disabled: testing }} disabled={testing}
            style={({ pressed }) => [styles.testButton, { borderColor: theme.border, opacity: pressed ? 0.72 : 1 }]}
            onPress={() => void testNotification()}>
            {testing ? <ActivityIndicator color={theme.icon} /> : (
              <>
                <Ionicons name="notifications-outline" size={18} color={theme.icon} accessible={false} />
                <Text style={[styles.label, semibold, { color: theme.text }]}>Test Notification</Text>
              </>
            )}
          </Pressable>
          {!!testMessage && <Text accessibilityLiveRegion="polite"
            style={[styles.description, regular, { color: theme.muted }]}>{testMessage}</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

export default function App() {
  return <SafeAreaProvider><HomeScreen /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  launch: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  launchLogo: { width: 280, height: 72, maxWidth: "100%" },
  safeArea: { flex: 1 },
  page: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  content: { width: "100%", maxWidth: 420, gap: 16 },
  branding: { alignItems: "center", gap: 8, marginBottom: 16 },
  logo: { width: 220, height: 48, maxWidth: "100%" },
  description: { fontSize: 16, lineHeight: 23 },
  card: { borderWidth: 1, borderRadius: 16, padding: 20, gap: 10 },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 6 },
  icon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  heading: { fontSize: 20, flexShrink: 1 },
  statusRow: { alignSelf: "flex-start", flexDirection: "row", alignItems: "center",
    gap: 8, paddingVertical: 5, paddingHorizontal: 10, borderRadius: 20 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  status: { fontSize: 16, flexShrink: 1 },
  label: { fontSize: 16 },
  permission: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10 },
  checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1,
    justifyContent: "center", alignItems: "center" },
  testButton: { minHeight: 48, padding: 12, borderRadius: 10, borderWidth: 1, gap: 8,
    flexDirection: "row", alignItems: "center", justifyContent: "center" },
  primary: { minHeight: 48, padding: 12, borderRadius: 10, flexDirection: "row",
    alignItems: "center", justifyContent: "center", gap: 8 },
  secondary: { alignSelf: "flex-start", minHeight: 44, marginTop: 4, paddingVertical: 10,
    paddingHorizontal: 14, borderWidth: 1, borderRadius: 10, justifyContent: "center" },
});
