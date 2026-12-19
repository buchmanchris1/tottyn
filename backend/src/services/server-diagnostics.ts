import { Resolver } from "node:dns/promises";
import { get, request as post } from "node:https";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";

export function baseUrl(value: unknown) {
  if (
    typeof value !== "string" ||
    value.length > 2048 ||
    /[?#\\\s]/.test(value.trim())
  )
    return;
  if (!/^https:\/\//i.test(value.trim())) return;
  const url = URL.parse(value.trim());
  if (
    !url ||
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    isIP(url.hostname) ||
    !/^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(url.hostname) ||
    /\.(localhost|local|internal|home|lan)$/i.test(url.hostname) ||
    !/^\/(?:[a-z0-9_-]+\/)*[a-z0-9_-]*$/i.test(url.pathname)
  )
    return;
  return url.href.replace(/\/+$/, "");
}

type Probe = "health" | "test";
type Result = {
  body?: string;
  code: number;
  ok: boolean;
  error?: string;
  authenticated?: boolean;
};
const invalid = "Invalid diagnostic response. Check the API schema.";
const unavailable =
  "Service unavailable. Check public DNS, HTTPS and service status.";
const timeout = "Diagnostic request timed out.";
const denied =
  "Authentication failed. Check the backend diagnostic credentials.";

function parseProbe(probe: Probe, body: string): Result {
  try {
    const value = JSON.parse(body);
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      value.status === (probe === "health" ? "healthy" : "ready") &&
      Object.keys(value).every(
        (k) => k === "status" || (probe === "test" && k === "authenticated"),
      ) &&
      (value.authenticated === undefined ||
        typeof value.authenticated === "boolean")
    ) {
      return { code: 200, ok: true, authenticated: value.authenticated };
    }
  } catch {
    /* Never include upstream content in errors. */
  }
  return { code: 200, ok: false, error: invalid };
}

export async function pinnedRequest(
  base: string,
  probe: Probe | "send" | `messages/${string}`,
  token?: string,
  submission?: { body: string; key: string },
): Promise<Result> {
  if (baseUrl(base) !== base) throw new Error("Invalid destination");
  const diagnostic = probe === "health" || probe === "test";
  const url = new URL(base + "/" + probe);
  const resolver = new Resolver({ timeout: 1600, tries: 1 });
  const answers = await Promise.allSettled([
    resolver.resolve4(url.hostname),
    resolver.resolve6(url.hostname),
  ]);
  const ips = answers.flatMap((result) =>
    result.status === "fulfilled" ? result.value : [],
  );
  if (!ips.length)
    return {
      code: 0,
      ok: false,
      error: answers.some(
        (r) => r.status === "rejected" && r.reason?.code === "ETIMEOUT",
      )
        ? timeout
        : unavailable,
    };
  if (ips.some((ip) => ipaddr.process(ip).range() !== "unicast"))
    throw new Error("Non-public destination");
  const address = ips[0];
  // Pin the validated address. HTTPS still verifies the original host. Never follow redirects.
  return new Promise<Result>((resolve) => {
    const request = (submission ? post : get)(
      url,
      {
        agent: false,
        rejectUnauthorized: true,
        method: submission ? "POST" : "GET",
        family: isIP(address),
        lookup: (_host, _options, callback) =>
          callback(null, address, isIP(address)),
        signal: AbortSignal.timeout(6000),
        ...(token
          ? {
              headers: {
                Authorization: "Bearer " + token,
                ...(submission
                  ? {
                      "Content-Type": "application/json",
                      "Idempotency-Key": submission.key,
                    }
                  : {}),
              },
            }
          : {}),
      },
      (response) => {
        const code = response.statusCode ?? 0;
        const finish = (result: Result) => {
          resolve(result);
          response.destroy();
        };
        const headers = response.headers ?? {};
        if (code === 401 || code === 403)
          return finish({ code, ok: false, error: denied });
        if (
          diagnostic &&
          code === 204 &&
          !headers["transfer-encoding"] &&
          Number(headers["content-length"] ?? 0) === 0
        )
          return finish({ code, ok: true });
        if (
          (code !== 200 && !(submission && code === 202)) ||
          !/^application\/json(?:\s*;|$)/i.test(headers["content-type"] ?? "")
        ) {
          return finish({
            code,
            ok: false,
            error: code >= 500 ? unavailable : invalid,
          });
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > (diagnostic ? 4096 : 65536))
            return finish({ code, ok: false, error: invalid });
          chunks.push(chunk);
        });
        response.on("error", () =>
          resolve({ code, ok: false, error: invalid }),
        );
        response.on("end", () => {
          const body = Buffer.concat(chunks).toString("utf8");
          resolve(
            diagnostic ? parseProbe(probe, body) : { code, ok: true, body },
          );
        });
      },
    );
    request.on("error", (error: NodeJS.ErrnoException) =>
      resolve({
        code: 0,
        ok: false,
        error: ["ABORT_ERR", "ETIMEDOUT"].includes(error.code ?? "")
          ? timeout
          : unavailable,
      }),
    );
    if (submission) request.end(submission.body);
  });
}

export async function diagnoseServer(api: string, credential?: string) {
  const base = baseUrl(api);
  const token =
    credential ??
    (base && baseUrl(process.env.SERVER_DIAGNOSTIC_BASE_URL) === base
      ? process.env.SERVER_DIAGNOSTIC_TOKEN
      : undefined);
  const check = async (probe: Probe): Promise<Result> => {
    if (!base)
      return { code: 0, ok: false, error: "Invalid public HTTPS destination." };
    try {
      return await pinnedRequest(
        base,
        probe,
        probe === "test" ? token : undefined,
      );
    } catch {
      return {
        code: 0,
        ok: false,
        error: "Cannot validate a public API destination.",
      };
    }
  };
  const [health, readiness] = await Promise.all([
    check("health"),
    check("test"),
  ]);
  const authentication =
    [health.code, readiness.code].some(
      (code) => code === 401 || code === 403,
    ) || readiness.authenticated === false
      ? "failed"
      : !token
        ? "unconfigured"
        : readiness.authenticated === true
          ? "authenticated"
          : "unverified";
  const error =
    authentication === "failed"
      ? denied
      : (health.error ??
        readiness.error ??
        (authentication === "unverified"
          ? "Readiness did not confirm authentication."
          : null));
  return { health, readiness, authentication, error };
}
