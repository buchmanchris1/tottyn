# Tottyn notification companion

Install the standalone APK, open Tottyn, and allow notifications. The app registers automatically and shows a device code while it waits for an administrator to approve it. After approval, tap **Try again** or reopen the app. **Open App** and notification taps open the dashboard in the default browser. The dashboard handles login.

## 1. Configure Firebase and the backend

Register Android app `com.tottyn.companion` in Firebase and enable FCM HTTP v1. Place the matching `google-services.json` in `mobile/` or point `GOOGLE_SERVICES_JSON` to the file. Give a Firebase service account send access to the project and set `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL` and `FCM_PRIVATE_KEY` on the backend. Keep those credentials out of the mobile app.

Set `MOBILE_PUSH_ENABLED=1` in the backend environment, then apply the migration before starting the updated server.

```powershell
cd backend
npm ci
npm run db:migrate
npm start
```

Approved registrations from earlier releases remain approved. Pending registrations expire after 24 hours. The delivery queue only includes approved devices whose account still has the Admin role. The worker rechecks this before dispatch.

## 2. Set the production app configuration

From `mobile/`, copy the example when creating a new local environment file and fill in its values.

```powershell
cd mobile
Copy-Item .env.example .env
npm ci
```

Set `EXPO_PUBLIC_MOBILE_ENVIRONMENT=production`. Set `EXPO_PUBLIC_API_URL` to the externally reachable HTTPS Express API origin and `EXPO_PUBLIC_DASHBOARD_URL` to the HTTPS web dashboard origin. These are origins without paths, credentials, queries, or fragments. Keep preview and development connected to their own backend and Firebase projects.

## 3. Install Android tools and create a release key

Install Node.js 22.13 or newer, JDK 17, and Android Studio with Android SDK Command-line Tools (latest). Set `JAVA_HOME` to the JDK directory and `ANDROID_HOME` to the SDK directory, typically `%LOCALAPPDATA%\Android\Sdk`. With a new PowerShell session, run:

```powershell
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" --licenses
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat" "platform-tools" "platforms;android-36" "build-tools;36.0.0" "ndk;27.1.12297006" "cmake;3.22.1"
```

For the **first** release, generate a key outside the repository. If an APK was already distributed, use its existing signing key instead.

```powershell
& "$env:JAVA_HOME\bin\keytool.exe" -genkeypair -v -storetype PKCS12 -keystore "$env:USERPROFILE\tottyn-release.p12" -alias tottyn -keyalg RSA -keysize 2048 -validity 10000
```

Set `ANDROID_KEYSTORE` to that file, `ANDROID_KEY_ALIAS=tottyn`, and `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_PASSWORD` to the key's passwords in the ignored local `.env` or a secret environment. For a keytool-generated PKCS12 store, set both passwords to the store password. Keep a secure backup of the original key and preserve it for every subsequent update. Set `ANDROID_VERSION_CODE` higher than every distributed release, including EAS builds.

## 4. Build and distribute

```powershell
cd mobile
npm run build:apk
Get-Item .\dist\tottyn.apk
```

The command validates release settings, runs Expo prebuild and Gradle, verifies the APK signature, and writes `mobile/dist/tottyn.apk` on success. If the command fails, an older APK may still be in that folder. Send the newly generated file through WhatsApp as a document. Android may ask the recipient to allow installation from the app opening the file. The recipient needs no developer account or companion software.

EAS is optional. For a cloud-built APK, configure its preview environment and the same signing key, then run `npx eas-cli build --platform android --profile preview`. EAS production remains an AAB build. iOS remains available separately through `npx eas-cli build --platform ios --profile preview` after configuring Apple signing and the APNs values in `backend/.env.mobile.example`.

## 5. Approve the device and test

Use PowerShell to sign in through the existing backend, list devices, and approve the UUID that matches the code on the phone. Keep the session token out of command history and logs.

```powershell
$api = "https://YOUR-EXPRESS-API-ORIGIN"
$login = Get-Credential -Message "Tottyn administrator"
$session = Invoke-RestMethod -Uri "$api/api/auth/login" -Method Post -ContentType "application/json" -Body (@{
  username = $login.UserName
  password = $login.GetNetworkCredential().Password
} | ConvertTo-Json)
$headers = @{ Authorization = "Bearer $($session.token)" }
Invoke-RestMethod -Uri "$api/api/mobile/admin/devices" -Headers $headers
$id = Read-Host "Paste the full ID that matches the device code"
Invoke-RestMethod -Uri "$api/api/mobile/admin/devices/$id/approve" -Method Post -Headers $headers

# To revoke a device when needed
Invoke-RestMethod -Uri "$api/api/mobile/admin/devices/$id" -Method Delete -Headers $headers
```

Run the revoke command only when removing access. After approval, confirm **Enabled** on the phone and trigger a scraper milestone in a test environment. Check foreground, background, normally closed and lock-screen presentation, notification taps, and **Open App**. Confirm that pending devices receive nothing and revoked devices receive no new deliveries. OS permission, Focus, network, battery controls, and force-stop settings can affect delivery. A provider-accepted push cannot be recalled.

Local checks from `mobile/` are `npm run typecheck`, `npm run lint`, `npx expo install --check`, `npm run doctor`, and `npm run config:check`. [Expo Android setup](https://docs.expo.dev/get-started/set-up-your-environment/) · [Firebase HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api)
