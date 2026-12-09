"use client";

import { useEffect, useState } from "react";
import type { MailProfileData } from "./management/data";

export async function profileRequest<T = void>(category = "", method = "GET", payload?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch("/api/mail-profiles" + (category ? "/" + category : ""), {
    method, cache: "no-store", signal,
    ...(payload && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) }),
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(body?.error?.message ?? "Mail profile settings are unavailable.");
  return body;
}

export function useMailProfiles() {
  const [data, setData] = useState<MailProfileData>();
  const [failed, setFailed] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    void profileRequest<MailProfileData>("", "GET", undefined, controller.signal).then((snapshot) => {
      if (controller.signal.aborted) return;
      setData(snapshot);
      setFailed(false);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [version]);
  const refresh = () => { setFailed(false); setVersion((value) => value + 1); };
  return { data, failed, refresh };
}
