export const signedOutEvent = "tottyn:signed-out";

export const authSuccessKey = "tottyn:auth-success";

export function redirectAfterAuth(action: "login" | "logout") {
  try {
    sessionStorage.setItem(authSuccessKey, action);
  } catch {
    // The redirect still works when storage is unavailable.
  }
  window.location.replace(action === "login" ? "/" : "/login");
}

export function finishSignOut(showSuccess = false) {
  try {
    localStorage.setItem(signedOutEvent, String(Date.now()));
  } catch {
    // Browsers can block storage. The current tab still signs out.
  }
  if (showSuccess) redirectAfterAuth("logout");
  else window.location.replace("/login");
}

export class AuthRequestError extends Error {
  constructor(message: string, readonly status: number, readonly fields: string[] = []) {
    super(message);
  }
}

export async function authRequest<T = void>(operation: string, method: string, body?: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/auth/" + operation, {
      method,
      headers: { "Content-Type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Could not reach the server. Try again.");
  }

  if (!response.ok) {
    if (response.status === 401 && operation !== "login") window.location.replace("/login");
    const result = await response.json().catch(() => null);
    const fields: unknown = result?.error?.fields;
    throw new AuthRequestError(result?.error?.message ?? "The request failed. Try again.", response.status,
      Array.isArray(fields) ? fields.filter((field): field is string => typeof field === "string") : []);
  }
  return response.status === 204 ? undefined as T : response.json();
}
