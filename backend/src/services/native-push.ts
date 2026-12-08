import { sign } from "node:crypto";
import { connect } from "node:http2";

export interface PushMessage {
  id: string;
  title: string;
  message: string;
  category: "updates" | "attention";
  priority: "normal" | "high";
  timestamp: string;
  destination: string;
}

type Outcome = "sent" | "invalid" | "retry" | "rejected" | "unconfigured";
const timeout = 7000;

function jwt(header: object, claims: object, key: string, algorithm: "RSA-SHA256" | "SHA256") {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const input = encode(header) + "." + encode(claims);
  return input + "." + sign(algorithm, Buffer.from(input), {
    key: key.replaceAll("\\n", "\n"), dsaEncoding: "ieee-p1363",
  }).toString("base64url");
}

let googleToken: { value: string; expiresAt: number } | undefined;
let appleToken: { value: string; expiresAt: number } | undefined;

async function getGoogleToken(email: string, key: string) {
  if (googleToken && googleToken.expiresAt > Date.now()) return googleToken.value;
  const endpoint = "https://oauth2.googleapis.com/token";
  const now = Math.floor(Date.now() / 1000);
  const assertion = jwt({ alg: "RS256", typ: "JWT" }, {
    iss: email, scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: endpoint, iat: now, exp: now + 3600,
  }, key, "RSA-SHA256");
  const response = await fetch(endpoint, {
    method: "POST", signal: AbortSignal.timeout(timeout), redirect: "error",
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion }),
  });
  if (!response.ok) throw new Error("FCM authorization unavailable");
  const token = await response.json() as { access_token: string; expires_in: number };
  if (!token.access_token) throw new Error("Missing FCM credential");
  googleToken = { value: token.access_token, expiresAt: Date.now() + (token.expires_in - 60) * 1000 };
  return googleToken.value;
}

async function sendFcm(pushToken: string, message: PushMessage): Promise<Outcome> {
  const { FCM_PROJECT_ID: project, FCM_CLIENT_EMAIL: email, FCM_PRIVATE_KEY: key } = process.env;
  if (!project || !email || !key) return "unconfigured";
  const response = await fetch(
    "https://fcm.googleapis.com/v1/projects/" + encodeURIComponent(project) + "/messages:send",
    {
      method: "POST", signal: AbortSignal.timeout(timeout), redirect: "error",
      headers: { Authorization: "Bearer " + await getGoogleToken(email, key), "Content-Type": "application/json" },
      body: JSON.stringify({
        message: {
          token: pushToken,
          notification: { title: message.title, body: message.message },
          data: {
            body: JSON.stringify(message),
            tag: "tottyn-" + message.id,
            categoryId: message.category,
          },
          android: {
            priority: message.priority === "high" ? "HIGH" : "NORMAL", ttl: "3600s",
            notification: {
              channel_id: message.category, tag: "tottyn-" + message.id, sound: "default",
              visibility: "PRIVATE",
            },
          },
        },
      }),
    },
  );
  if (response.ok) {
    await response.body?.cancel();
    return "sent";
  }
  const body = await response.json().catch(() => null) as { error?: { details?: { errorCode?: string }[] } } | null;
  if (body?.error?.details?.some(({ errorCode }) => errorCode === "UNREGISTERED")) return "invalid";
  if (response.status === 401) googleToken = undefined;
  return response.status === 401 || response.status === 429 || response.status >= 500 ? "retry" : "rejected";
}

function sendApns(pushToken: string, message: PushMessage): Promise<Outcome> {
  const { APNS_TEAM_ID: team, APNS_KEY_ID: keyId, APNS_PRIVATE_KEY: key, APNS_TOPIC: topic } = process.env;
  if (!team || !keyId || !key || !topic) return Promise.resolve("unconfigured");
  const now = Math.floor(Date.now() / 1000);
  if (!appleToken || appleToken.expiresAt <= Date.now()) {
    appleToken = { value: jwt({ alg: "ES256", kid: keyId }, { iss: team, iat: now }, key, "SHA256"),
      expiresAt: Date.now() + 45 * 60 * 1000 };
  }
  const authorization = "bearer " + appleToken.value;
  const endpoint = process.env.APNS_SANDBOX === "1" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";

  return new Promise((resolve) => {
    const client = connect(endpoint);
    let settled = false;
    const finish = (outcome: Outcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(outcome);
      client.destroy();
    };
    const timer = setTimeout(() => finish("retry"), timeout);
    client.on("error", () => finish("retry"));
    const request = client.request({
      ":method": "POST", ":path": "/3/device/" + pushToken, authorization,
      "content-type": "application/json",
      "apns-topic": topic, "apns-push-type": "alert",
      "apns-priority": message.priority === "high" ? "10" : "5",
      "apns-collapse-id": "tottyn-" + message.id, "apns-expiration": String(now + 3600),
    });
    let status = 0;
    let body = "";
    request.setEncoding("utf8");
    request.on("response", (headers) => { status = Number(headers[":status"]); });
    request.on("data", (chunk: string) => { body += chunk; });
    request.on("error", () => finish("retry"));
    request.on("end", () => {
      if (status === 200) return finish("sent");
      if (status === 410) return finish("invalid");
      if (status === 400 && /"BadDeviceToken"|"DeviceTokenNotForTopic"/.test(body)) return finish("invalid");
      if (status === 403) appleToken = undefined;
      return finish(status === 403 || status === 429 || status >= 500 ? "retry" : "rejected");
    });
    request.end(JSON.stringify({
      ...message,
      aps: {
        alert: { title: message.title, body: message.message }, sound: "default",
        category: message.category, "thread-id": "tottyn-" + message.category,
      },
    }));
  });
}

export async function sendNativePush(platform: "android" | "ios", token: string, message: PushMessage): Promise<Outcome> {
  try {
    return await (platform === "android" ? sendFcm(token, message) : sendApns(token, message));
  } catch {
    return "retry";
  }
}
