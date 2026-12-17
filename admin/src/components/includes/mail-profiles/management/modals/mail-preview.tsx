import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  IoNotificationsOutline as BellIcon,
  IoFileTrayOutline as InboxIcon,
  IoMailOutline as MailIcon,
} from "react-icons/io5";

interface MailPreviewProps {
  subject: string;
  body?: string;
  bodyHtml?: string;
  senderName?: string;
}

const sampleBody = "Thanks for taking the time to connect.";
const labelClass =
  "flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-white/90";
const frameClass =
  "overflow-hidden rounded-xl border border-gray-200 bg-white shadow-theme-sm dark:border-gray-700 dark:bg-gray-800";
const chromeClass =
  "flex items-center justify-between border-b border-gray-200 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-700 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300";
const timeClass =
  "shrink-0 text-xs tabular-nums text-gray-500 dark:text-gray-400";

export default function MailPreview({
  subject,
  senderName = "",
  body = sampleBody,
  bodyHtml,
}: MailPreviewProps) {
  const snippet = body.trim().replace(/\s+/g, " ").slice(0, 240);
  const preview = subject.trim() || "(no subject)";
  const sender = senderName.trim() || "(no sender name)";

  return (
    <section aria-label="Live Gmail preview" className="space-y-3">
      <h3 className="text-sm font-semibold text-gray-800 dark:text-white/90">
        Live Gmail preview
      </h3>
      <Card size="sm" variant="preview">
        <p className={labelClass}>
          <InboxIcon size={20} aria-hidden="true" className="size-4" />
          Desktop inbox · Unopened
        </p>
        <div className={frameClass}>
          <div className={chromeClass}>
            <span>Inbox</span>
            <Badge color="primary" size="sm">
              Unread
            </Badge>
          </div>
          <div className="flex min-w-0 items-center gap-3 bg-brand-50 px-3 py-3 text-sm text-gray-800 dark:bg-brand-500/15 dark:text-white/90">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-brand-500 dark:bg-brand-400"
            />
            <div className="grid min-w-0 flex-1 gap-1 sm:flex sm:items-baseline sm:gap-3">
              <span className="truncate font-semibold sm:w-28 sm:shrink-0">
                {sender}
              </span>
              <p className="min-w-0 truncate">
                <span className="font-semibold">{preview}</span>
                <span className="text-gray-500 dark:text-gray-400">
                  {" "}
                  · {snippet}
                </span>
              </p>
            </div>
            <span className={timeClass}>10:42 AM</span>
          </div>
        </div>
      </Card>

      <Card size="sm" variant="preview">
        <p className={labelClass}>
          <BellIcon size={20} aria-hidden="true" className="size-4" />
          Mobile notification
        </p>
        <div className="mx-auto w-full max-w-xs rounded-2xl border border-gray-200 bg-linear-to-b from-brand-50 to-gray-100 p-3 shadow-theme-sm dark:border-gray-700 dark:from-brand-950 dark:to-gray-800">
          <p className="pb-2 text-center text-title-lg font-semibold text-gray-800 tabular-nums dark:text-white/90">
            10:42
          </p>
          <div className="flex items-start gap-2 rounded-xl bg-white p-3 text-sm shadow-theme-xs dark:bg-gray-900">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-300">
              <MailIcon aria-hidden="true" className="size-4" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex justify-between gap-2 text-xs text-gray-500 dark:text-gray-400">
                <span>Gmail</span>
                <span>Now</span>
              </div>
              <p className="mt-1 truncate font-semibold text-gray-800 dark:text-white/90">
                {sender}
              </p>
              <p className="truncate text-gray-800 dark:text-white/90">
                {preview}
              </p>
              <p className="truncate text-xs text-gray-500 dark:text-gray-400">
                {snippet}
              </p>
            </div>
          </div>
        </div>
      </Card>

      <Card size="sm" variant="preview">
        <p className={labelClass}>
          <MailIcon aria-hidden="true" className="size-4" />
          Desktop message · Opened
        </p>
        <div className={frameClass}>
          <div className={chromeClass}>Inbox / Message</div>
          <div className="space-y-3 p-3 sm:p-4">
            <p className="text-lg font-semibold wrap-anywhere text-gray-800 dark:text-white/90">
              {preview}
            </p>
            <div className="flex items-center gap-2">
              <Avatar size="sm" aria-hidden="true">
                <AvatarFallback className="bg-brand-50 font-semibold text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                  {senderName.trim().charAt(0).toUpperCase() || "?"}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-800 dark:text-white/90">
                  {sender}
                </p>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  To me
                </p>
              </div>
              <span className={timeClass}>10:42 AM</span>
            </div>
            <div className="border-t border-gray-200 pt-3 text-sm wrap-anywhere text-gray-700 dark:border-gray-700 dark:text-gray-300">
              {bodyHtml ? (
                <iframe
                  title="Formatted message preview"
                  sandbox=""
                  referrerPolicy="no-referrer"
                  className="h-72 w-full rounded-md bg-white"
                  srcDoc={`<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"><style>body{margin:8px;font:14px/1.5 Arial,sans-serif;overflow-wrap:anywhere}pre{white-space:pre-wrap}a{color:blue;text-decoration:underline}</style>${bodyHtml.replace(/<a\b[^>]*>/gi, "<a>")}`}
                />
              ) : (
                <p className="whitespace-pre-wrap">{body}</p>
              )}
            </div>
          </div>
        </div>
      </Card>
    </section>
  );
}
