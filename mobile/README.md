# Tottyn notification companion

Tottyn is a single-screen Android and iOS app for private, administrator-approved notifications. The **Open App** button and notification taps open the dashboard in the default browser. The dashboard handles web login.

## Install and run

From `mobile/`:

```bash
npm ci
npm run typecheck
npm run lint
npx expo install --check
npm run doctor
npm run config:check
npm start
```

Copy `.env.example` to `.env` and fill in the API and dashboard origins. During development use a reachable device-to-host address and prefer HTTPS. A physical phone cannot reach the computer's backend at its own localhost. Native platform network policies may block plain HTTP even in development. Use a native development build with `npm run android` or `npm run ios`. Local iOS compilation requires macOS and Xcode. Expo Go does not provide the production push workflow.

Configure EAS with `npx eas-cli init` and set up the named EAS environments from `.env.example`. Keep distinct backend databases and provider projects for development, preview, and production. Build profiles share the same native identifiers and replace each other on a device. Configure separate identifiers and provider projects before distributing variants that need to coexist.

## Native setup and builds

### Android

1. Register `com.tottyn.companion` in your Firebase project, enable Firebase Cloud Messaging HTTP v1, and download the matching Android `google-services.json`. Set `GOOGLE_SERVICES_JSON` to its local path or provide it as an EAS file variable.
2. Give the backend FCM service account permission to send messages in that project. Configure its project ID, client email and private key in the backend secret store. The Android configuration is public client configuration. It must never be replaced by a service account key file.
3. Configure or import the Android signing keystore in EAS. Use an upload key for Play App Signing as appropriate.

```bash
npx eas-cli build --platform android --profile development
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform android --profile production
```

Preview produces an internal APK. Production produces an AAB.

### iOS

1. Register `com.tottyn.companion` as an explicit Apple App ID with Push Notifications enabled.
2. Configure an Apple Developer Team, signing certificates and provisioning profiles in EAS. Register test devices for internal builds.
3. Create an APNs signing key. Set the key, key ID, team ID, bundle ID (topic) and APNs environment on the backend. Match the built app's `aps-environment` entitlement. Internal distribution can use a production entitlement.
4. Use the production build with App Store Connect and TestFlight or App Store distribution.

```bash
npx eas-cli build --platform ios --profile development
npx eas-cli build --platform ios --profile preview
npx eas-cli build --platform ios --profile production
npx eas-cli submit --platform ios --profile production
```

### Verified provisioning links

Set the same HTTPS origin in the backend's `MOBILE_LINK_ORIGIN` and the app's `EXPO_PUBLIC_MOBILE_LINK_ORIGIN`. Serve the following directly over HTTPS, without redirects:

- `/.well-known/assetlinks.json` with Android package `com.tottyn.companion`, the relevant distribution signing certificate SHA-256 fingerprints, and `delegate_permission/common.handle_all_urls`.
- `/.well-known/apple-app-site-association` with the Apple Team ID plus bundle ID and a component matching `/mobile/provision`.

Provide a simple fallback page on `/mobile/provision` that instructs the admin to install and open Tottyn. The one-time code travels in a URL fragment. Keep it out of analytics, support tickets and logs. Use the development-only `tottyn://provision#code=…` fallback with trusted test devices when verified links are unavailable.

## Backend and device management

Copy the relevant settings from [the backend example](../backend/.env.mobile.example) into the backend's own environment. Apply the existing migration command from `backend/` with `npm run db:migrate`. Enable the worker with `MOBILE_PUSH_ENABLED=1` after configuring the providers you intend to test. Keep the backend reachable over HTTPS and attach your normal ingress rate limits. The existing Redis rate limit also covers these endpoints.

Use an authenticated **Admin** session bearer token with the Express API. A session can be obtained from the existing `POST /api/auth/login` operation using a trusted local API client. Disable request/response logging for credential operations and avoid putting secrets in shell history. The mobile app itself has no admin credentials.

| Method and path | Purpose |
| --- | --- |
| `POST /api/mobile/admin/provision` | Returns a link with a 10-minute, single-use code. Open it directly on the intended device. |
| `GET /api/mobile/admin/devices` | Lists the signed-in admin's registrations and last-seen times. |
| `DELETE /api/mobile/admin/devices/:id` | Revokes a registration and stops future deliveries. |
| `POST /api/mobile/register` | Exchanges the link and native push token for a device credential. Called by the app. |
| `PUT /api/mobile/registration` | Verifies a device credential, restores its registration and updates or clears its push token. Called by the app. |

If registration is lost after reinstall, revoke the old device before opening a fresh link. If a provisioning response is lost, revoke any device entry created during that attempt and generate a replacement link. Device credential and approval lookups use digests, and the app stores its credential in the OS secure store. A removed administrator's device is ineligible for delivery. Revocation cannot recall a push that the provider already accepted.

### Delivery and privacy

Existing PostgreSQL notification inserts transactionally enqueue delivery rows for approved devices. New registrations do not receive historical notifications. The existing backend process leases delivery rows and uses FCM HTTP v1 on Android and direct APNs on iOS. A notification/device constraint and provider tags reduce duplicates. Transient errors retry with bounded exponential backoff, and stale deliveries expire. Definitively invalid tokens are cleared only if the device still holds the token encountered by the attempt. Provider acceptance is recorded separately from OS display, which remains under the system's control.

Native pushes show the event type with a short prompt to view details. Lead information and detailed operational messages remain in the authenticated dashboard. The mobile client restricts tap destinations to configured dashboard sections and opens them without credentials. Provider delivery is not an end-to-end encrypted messaging channel.

## Appearance and behavior

The original SVGs in `logo/` are authoritative. The files in `assets/` are native derivatives. The Android small icon uses white brand strokes on transparency. App icons, native splash, notification icon/accent, application links, and entitlement changes require a new native build. Outfit and theme tokens follow the admin dashboard. Channel IDs and foreground behavior live in `src/notifications/config.ts`; provider message priority, category, and APNs thread grouping live on the backend. Android users control channel settings after creation. Publish a new channel ID if an app update needs different channel defaults, and update the backend category together with the mobile build.

## Validation workflow

- On a test admin, issue a link, restore registration after a cold launch, test expiry and reuse, rotate the token, then revoke the device and confirm it stops receiving new events.
- Turn network access and notification permission off independently. Verify Offline is distinct from Disabled, and repeat with a revoked registration.
- On both platforms, trigger real scraper milestones in a test environment. Check native sound, grouping, banners, tapping, and the dashboard's unread updates. Repeat with the phone locked and the app foregrounded, backgrounded, and normally closed.
- Use the OS notification settings if alerts are muted. Focus, notification summaries, battery controls, Android force-stop and other platform conditions can suppress or delay delivery. No background keep-alive runs to override those controls.

Native setup references are available in [Expo's notifications guide](https://docs.expo.dev/versions/v57.0.0/sdk/notifications/), [Firebase HTTP v1](https://firebase.google.com/docs/cloud-messaging/send/v1-api), and [Apple's APNs provider documentation](https://developer.apple.com/documentation/usernotifications/establishing-a-connection-to-apns).
