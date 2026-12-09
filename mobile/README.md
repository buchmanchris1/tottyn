# Tottyn notification companion

Tottyn has one screen for notification status and an **Open App** button that launches the authenticated dashboard in the phone's browser.

## Develop on Android with Expo Go

```powershell
cd mobile
npm install
npm run dev
```

Connect the phone and the computer to the same private Wi-Fi, then scan the terminal QR in Expo Go. Use an Expo Go version that supports SDK 57. Set `mobile/.env` from `.env.example`. This workstation uses `http://192.168.0.100:4000` for the API and `http://192.168.0.100:3000` for the dashboard. For dashboard login on the phone, set `ADMIN_LAN_ORIGIN=http://192.168.0.100:3000` in the admin's local environment. Keep its normal `ADMIN_ORIGIN` configured. Allow ports 3000, 4000, and 8081 only on the trusted local subnet if Windows Firewall blocks them.

Expo Go shows **Expo Go Preview** and offers a local test notification. It never registers a device with Tottyn. Real FCM registration, administrator approval, and system push delivery require the standalone app. [Expo notification capabilities](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/)

## Build the standalone APK when ready

Set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_DASHBOARD_URL` to public HTTPS origins in the linked EAS project's **production** environment. EAS sets `EXPO_PUBLIC_MOBILE_ENVIRONMENT=production` through the build profile. Keep the Android Firebase client file at `mobile/google-services.json` for `com.tottyn.companion`. The repository-root `.easignore` permits that client file and excludes the backend, local environment files and signing keys. Firebase service-account credentials belong only on the backend.

```powershell
cd mobile
npm run build:apk
```

Use the existing Tottyn EAS project and its remote signing credentials. The production profile builds a signed APK and increments the Android version code for updates.

After installing the signed APK, allow notifications and match the phone's device code against `GET /api/mobile/admin/devices`. Use the existing signed-in Admin API session to call `POST /api/mobile/admin/devices/:id/approve`. Reopen Tottyn or tap **Try again**. Revoke with `DELETE /api/mobile/admin/devices/:id`. Validate the backend migration and start the push worker with `MOBILE_PUSH_ENABLED=1` and the backend-only FCM credentials before testing.

Test actual notifications on a signed build in the foreground, background and normally closed states. System permissions, Focus, battery controls and force-stop can affect delivery.

## Checks

```powershell
npm run typecheck
npm run lint
npm run doctor
npx expo config --type public
npx eas-cli@latest project:info
```
