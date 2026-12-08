const { readFileSync } = require("node:fs");
const { isIP } = require("node:net");

function requireReleaseOrigins() {
  for (const key of ["EXPO_PUBLIC_API_URL", "EXPO_PUBLIC_DASHBOARD_URL"]) {
    const url = URL.parse(process.env[key] || "");
    if (!url || url.protocol !== "https:" || url.username || url.password ||
        url.pathname !== "/" || url.search || url.hash || !url.hostname.includes(".") ||
        isIP(url.hostname.replace(/^\[|\]$/g, "")) ||
        /(^|\.)(localhost|local|internal|test|invalid|example)\.?$/i.test(url.hostname)) {
      throw new Error(key + " must be a public HTTPS origin for a distributable build.");
    }
  }
}

function validateFirebase(filename) {
  let config;
  try {
    config = JSON.parse(readFileSync(filename, "utf8"));
  } catch {
    throw new Error("Set GOOGLE_SERVICES_JSON to the downloaded Android google-services.json file.");
  }
  const client = config.client?.find(
    ({ client_info }) => client_info?.android_client_info?.package_name === "com.tottyn.companion",
  );
  if (!config.project_info?.project_id || !config.project_info?.project_number ||
      !client?.client_info?.mobilesdk_app_id || !client.api_key?.some(({ current_key }) => current_key)) {
    throw new Error("Firebase Android configuration must contain the com.tottyn.companion client.");
  }
}

module.exports = { requireReleaseOrigins, validateFirebase };
