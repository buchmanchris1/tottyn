function httpUrl(value?: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const allowHttp = __DEV__ && process.env.EXPO_PUBLIC_MOBILE_ENVIRONMENT === "development";
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || (url.protocol !== "https:" &&
        !(allowHttp && url.protocol === "http:"))) return null;
    return url;
  } catch {
    return null;
  }
}

export const apiUrl = httpUrl(process.env.EXPO_PUBLIC_API_URL);
export const dashboardUrl = httpUrl(process.env.EXPO_PUBLIC_DASHBOARD_URL);
const linkOrigin = httpUrl(process.env.EXPO_PUBLIC_MOBILE_LINK_ORIGIN)?.origin;
const dashboardSections = new Set([
  "", "scraper", "leads", "mail-profiles", "mailers", "bmailers", "developer", "settings", "profile",
]);

export function destinationUrl(destination: unknown) {
  if (!dashboardUrl) return null;
  if (typeof destination !== "string" || destination.length > 512) return dashboardUrl;
  try {
    const url = new URL(destination, dashboardUrl.origin);
    const section = url.pathname.split("/")[1];
    if (url.origin === dashboardUrl.origin && !url.username && !url.password && dashboardSections.has(section)) {
      url.search = "";
      url.hash = "";
      return url;
    }
  } catch {
    // An invalid tap destination falls back to the dashboard.
  }
  return dashboardUrl;
}

export function provisioningCode(value: string) {
  try {
    const url = new URL(value);
    const schemeLink = process.env.EXPO_PUBLIC_MOBILE_ENVIRONMENT === "development" &&
      url.protocol === "tottyn:" && url.host === "provision" && !url.pathname;
    const verifiedLink = url.protocol === "https:" && url.origin === linkOrigin && url.pathname === "/mobile/provision";
    if (url.username || url.password || (!schemeLink && !verifiedLink)) return null;
    const code = new URLSearchParams(url.hash.slice(1)).get("code");
    return code && /^[a-f0-9]{64}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}
