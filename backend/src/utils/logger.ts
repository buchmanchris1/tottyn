export function log(
  level: "info" | "error",
  event: string,
  details: Record<string, unknown> = {},
) {
  const write = level === "error" ? console.error : console.log;
  write(
    JSON.stringify({
      time: new Date().toISOString(),
      level,
      event,
      ...details,
    }),
  );
}
