function httpUrl(value?: string, browserOnly = false) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const environment = process.env.EXPO_PUBLIC_MOBILE_ENVIRONMENT;
    const allowHttp = (__DEV__ && environment === "development") ||
      (browserOnly && environment === "notification-test");
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || (url.protocol !== "https:" &&
        !(allowHttp && url.protocol === "http:"))) return null;
    return url;
  } catch {
    return null;
  }
}

export const apiUrl = process.env.EXPO_PUBLIC_MOBILE_ENVIRONMENT === "notification-test"
  ? null : httpUrl(process.env.EXPO_PUBLIC_API_URL);
export const dashboardUrl = httpUrl(process.env.EXPO_PUBLIC_DASHBOARD_URL, true);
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
