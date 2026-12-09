export function acceptsAdminOrigin(request: Request) {
  const origin = request.headers.get("origin");
  return origin !== null && (origin === process.env.ADMIN_ORIGIN ||
    (process.env.NODE_ENV === "development" && origin === process.env.ADMIN_LAN_ORIGIN));
}
