import type { Redis } from "ioredis";
import { load, type CheerioAPI } from "cheerio";

type Lead = {
  source?: "public_record" | "manual_review";
  serialNumber: string;
  correspondentName: string;
  correspondentEmail: string;
  correspondentEmails: string[];
  correspondentAddress: string;
  correspondentPhone: string | null;
};

export type LookupResult =
  | { state: "matched"; lead: Lead }
  | { state: "filtered" }
  | { state: "review"; reason: string; draft?: Omit<Lead, "serialNumber"> }
  | { state: "failed"; reason: string }
  | { state: "retry"; delay: number; countAttempt: boolean };

const tidy = (value: string) => value.replace(/\s+/g, " ").trim();
export const validCorrespondentEmail = (value: string) =>
  value.length <= 254 && /^[\w.!#$%&'*+\/=?^`{|}~-]+@[\da-z.-]+\.[a-z]{2,}$/i.test(value);

function findFields($: CheerioAPI, keys: ReturnType<CheerioAPI>, label: string) {
  return keys.filter((_, key) => tidy($(key).text()).replace(/:$/, "").toLowerCase() === label).next(".value");
}

export function classifyCase(html: string, serial: string): LookupResult {
  const review = (reason: string, draft?: Omit<Lead, "serialNumber">): LookupResult => ({ state: "review", reason, draft });
  const $ = load(html);
  function section(title: RegExp) {
    return $("h2").filter((_, node) => title.test(tidy($(node).text())))
      .first().next(".toggle_container").find(".sectionContainer").first();
  }
  if (tidy(findFields($, $(".key"), "us serial number").first().text()) !== serial) {
    return review("USPTO response did not verify the case serial number.");
  }
  const correspondence = section(/^Attorney\/Correspondence Information$/i);
  const field = (label: string) => findFields($, correspondence.find(".key"), label);
  const attorneyHeadings = correspondence.find("h3, h4, div, span, p, td, th")
    .toArray().map((node) => tidy($(node).text()));
  const noAttorney = attorneyHeadings.some((heading) => /^Attorney of Record\s*[-–—]\s*None$/i.test(heading));
  const attorneyName = field("attorney name").toArray()
    .some((node) => !/^(?:none|n\/a|[-–—])?$/i.test(tidy($(node).text())));
  if (attorneyName || (!noAttorney && attorneyHeadings.some((heading) => /^Attorney of Record:?$/i.test(heading)))) {
    return { state: "filtered" };
  }
  const address = field("correspondent name/address");
  address.find("br").replaceWith("\n");
  address.children("div").after("\n");
  const [correspondentName = "", ...addressLines] = address.length === 1
    ? address.text().split("\n").map(tidy).filter(Boolean) : [];
  const email = field("correspondent e-mail");
  email.find("br").replaceWith(" ");
  email.find("a").after(" ");
  const emails = [...new Set(email.toArray().flatMap((node) => $(node).text().split(/[\s,;]+/))
    .filter(validCorrespondentEmail)
    .map((address) => address.toLowerCase()))];
  const draft = {
    correspondentName,
    correspondentEmail: emails[0] ?? "",
    correspondentEmails: emails,
    correspondentAddress: addressLines.join(", "),
    correspondentPhone: tidy(field("phone").text()) || null,
  };
  const ownerNames = findFields($, section(/^Current Owner\(s\) Information$/i).find(".key"), "owner name")
    .map((_, value) => tidy($(value).text())).get();
  const normalize = (name: string) => name.normalize("NFKC").toLowerCase();
  const hasAttorneyEmail = Boolean(tidy(field("attorney primary email address").text()));
  if (!noAttorney) {
    return review(hasAttorneyEmail
      ? "An email appears in the attorney section and representation is unclear."
      : "No explicit confirmation that the case has no attorney of record.", draft);
  }
  if (address.length !== 1) return review("Correspondent identity is missing or ambiguous.");
  if (!correspondentName || ownerNames.filter((name) => normalize(name) === normalize(correspondentName)).length !== 1) {
    return review("Correspondent does not uniquely match a listed current owner.", draft);
  }
  if (!emails.length) return review(hasAttorneyEmail
    ? "Correspondent email is missing. Check the email listed in the attorney section."
    : "No valid correspondent email was found.", draft);
  return { state: "matched", lead: { serialNumber: serial, ...draft, source: "public_record" } };
}

export async function lookupCase(redis: Redis, serial: string): Promise<LookupResult> {
  const throttle = "tottyn:tsdr:request";
  if (!(await redis.set(throttle, "1", "PX", 2000, "NX"))) {
    return { state: "retry", delay: Math.max(1000, await redis.pttl(throttle)), countAttempt: false };
  }
  try {
    const response = await fetch(`https://tsdr.uspto.gov/statusview/sn${serial}`, {
      headers: { Accept: "text/html", "User-Agent": "TOTTYN/1.0 (public trademark status lookup)" },
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    });
    if (response.status === 429) {
      const header = response.headers.get("Retry-After");
      const retryAfter = header && /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header ?? "") - Date.now();
      const delay = Math.max(60000, Number.isFinite(retryAfter) ? retryAfter : 0);
      await redis.set(throttle, "1", "PX", delay);
      return { state: "retry", delay, countAttempt: false };
    }
    if (response.status >= 500) return { state: "retry", delay: 5000, countAttempt: true };
    if (!response.ok) return { state: "failed", reason: `USPTO returned HTTP ${response.status}.` };
    return classifyCase(await response.text(), serial);
  } catch {
    return { state: "retry", delay: 5000, countAttempt: true };
  }
}
