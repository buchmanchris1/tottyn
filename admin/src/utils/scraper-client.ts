"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";

type Resource = "batch" | "leads";
export const scraperNotificationsChanged = "tottyn:scraper-notifications-changed";

export class ScraperRequestError extends Error {
  constructor(message: string, readonly fields: string[]) {
    super(message);
  }
}

export async function scraperRequest<T>(resource: Resource | "review" | "flush", method = "GET", body?: object): Promise<T> {
  const response = await fetch(`/api/scraper/${resource}`, {
    method, cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (response.status === 401) window.location.replace("/login");
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const fields: unknown = data?.error?.fields;
    throw new ScraperRequestError(
      data?.error?.message ?? "Could not reach the scraper service.",
      Array.isArray(fields) ? fields.filter((field): field is string => typeof field === "string") : [],
    );
  }
  return response.status === 204 ? undefined as T : response.json();
}

export function useScraperFeed<T>(resource: Resource) {
  const [data, setData] = useState<T>();
  const [unavailable, setUnavailable] = useState(false);
  const [connection, reconnect] = useState(0);
  useEffect(() => {
    let active = true;
    let reported = false;
    let outageTimer: number | undefined;
    const reportUnavailable = (message: string) => {
      if (!active || reported) return;
      reported = true;
      setUnavailable(true);
      toast.error(message, { id: `feed-${resource}` });
    };
    const source = new EventSource(`/api/scraper/${resource}?stream=1`);
    source.onopen = () => {
      window.clearTimeout(outageTimer);
      outageTimer = undefined;
    };
    source.onmessage = ({ data: snapshot }) => {
      setData(JSON.parse(snapshot) as T);
      reported = false;
      setUnavailable(false);
      toast.dismiss(`feed-${resource}`);
    };
    source.addEventListener("unavailable", (event) => {
      if ((event as MessageEvent).data === "401") window.location.replace("/login");
      else reportUnavailable("Live updates interrupted. Reconnecting.");
    });
    source.onerror = () => {
      if (source.readyState !== EventSource.CLOSED) {
        outageTimer ??= window.setTimeout(() => reportUnavailable("Live updates are unavailable."), 8000);
        return;
      }
      window.clearTimeout(outageTimer);
      void scraperRequest<T>(resource).then(() => {
        reportUnavailable("Live updates disconnected.");
      }).catch((failure: Error) => {
        reportUnavailable(failure.message);
      });
    };
    return () => {
      active = false;
      window.clearTimeout(outageTimer);
      source.close();
      toast.dismiss(`feed-${resource}`);
    };
  }, [resource, connection]);
  return { data, unavailable, reconnect: () => {
    if (unavailable) setData(undefined);
    setUnavailable(false);
    reconnect((value) => value + 1);
  } };
}
