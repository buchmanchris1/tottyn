import type {
  SettingsRecord,
  SettingsSection,
} from "@/components/common/record-management/types";

export const roles = ["Admin", "Developer", "Tester"] as const;

export function userSettings(rows: SettingsRecord[]): SettingsSection {
  return {
    title: "Users",
    item: "User",
    fields: [
      { name: "name", label: "Name" },
      { name: "username", label: "Username" },
      { name: "email", label: "Email", type: "email" },
      { name: "role", label: "Role", options: roles },
      { name: "password", label: "Password", type: "password" },
      { name: "confirmPassword", label: "Confirm Password", type: "password" },
    ],
    rows,
  };
}

export async function userRequest<T>(path = "", method = "GET", body?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(`/api/users${path}`, {
    method,
    cache: "no-store",
    signal,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => undefined);
    throw new Error(payload?.error?.message ?? `Could not complete the request (${response.status}).`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
