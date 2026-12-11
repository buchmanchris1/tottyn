"use client";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Spinner } from "@/components/ui/spinner";
import { IoNotifications as BellIcon, IoClose as XIcon } from "react-icons/io5";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import NotificationRow from "./notification-row";
import type { NotificationItem } from "./types";
import { scraperNotificationsChanged } from "@/utils/scraper-client";

export default function NotificationDropdown() {
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[] | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const notifying = items?.some((item) => item.unread) ?? false;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let loading = false;

    async function load() {
      if (loading || document.hidden) return;
      loading = true;
      try {
        const response = await fetch("/api/notifications", { signal, cache: "no-store" });
        if (!response.ok && response.status !== 401 && response.status !== 403) {
          throw new Error("Notifications unavailable");
        }
        const latest: NotificationItem[] = response.ok ? await response.json() : [];
        if (signal.aborted) return;
        setItems(latest);
        setUnavailable(false);

        const ids = latest.filter((item) => item.unread).map((item) => item.id);
        if (isOpen && ids.length) {
          const marked = await fetch("/api/notifications", {
            method: "POST",
            signal,
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ids }),
          });
          if (marked.ok && !signal.aborted) {
            setItems(latest.map((item) => ({ ...item, unread: false })));
          }
        }
      } catch {
        if (!signal.aborted) setUnavailable(true);
      } finally {
        loading = false;
      }
    }

    void load();
    const timer = window.setInterval(load, 15000);
    window.addEventListener("focus", load);
    const reload = () => {
      controller.abort();
      setRefresh((value) => value + 1);
    };
    window.addEventListener(scraperNotificationsChanged, reload);
    document.addEventListener("visibilitychange", load);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", load);
      window.removeEventListener(scraperNotificationsChanged, reload);
      document.removeEventListener("visibilitychange", load);
    };
  }, [isOpen, refresh]);

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon-lg"
            className="relative"
            aria-label={notifying ? "Notifications, unread updates" : "Notifications"}
          >
            {notifying && <span aria-hidden="true" className="absolute inset-e-0 -top-0.5 z-10 size-2 translate-x-1/2 rounded-full bg-orange-400" />}
            <BellIcon size={20} className="size-auto!" />
          </Button>
        }
      />

      <DropdownMenuContent
        align="end"
        sideOffset={12}
        className="w-90.25 max-w-[calc(100vw-2rem)] overflow-hidden p-3 dark:bg-[#1E2635]"
      >
        <div className="flex items-center justify-between pb-3">
          <h5 className="text-title-sm font-semibold text-gray-800 dark:text-gray-200">
            Notifications
          </h5>
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => setIsOpen(false)}
            aria-label="Close notifications"
          >
            <XIcon className="size-5" />
          </Button>
        </div>

        <DropdownMenuSeparator className="my-0" />

        {unavailable && (
          <div role="status" className="flex items-center justify-between gap-2 px-3 py-3 text-sm text-gray-600 dark:text-gray-300">
            Notifications are temporarily unavailable.
            <Button variant="outline" size="sm" onClick={() => setRefresh((value) => value + 1)}>Retry</Button>
          </div>
        )}
        {!unavailable && !items && (
          <div role="status" className="flex justify-center px-3 py-8 text-gray-500 dark:text-gray-400">
            <Spinner aria-hidden="true" />
            <span className="sr-only">Loading notifications…</span>
          </div>
        )}
        {!unavailable && items?.length === 0 && (
          <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
            <BellIcon aria-hidden="true" className="size-6 text-gray-400" />
            <p className="text-sm font-medium text-gray-800 dark:text-gray-200">You’re all caught up.</p>
            <p className="text-xs text-gray-500 dark:text-gray-400">New updates will appear here.</p>
          </div>
        )}
        {!!items?.length && <ScrollArea viewportClassName="max-h-[min(24rem,55vh)]">
          <div className="flex flex-col pe-2">
            {items.map((item) => (
              <Fragment key={item.id}>
                <DropdownMenuItem render={<Link href={item.href} />} nativeButton={false} className="flex items-start gap-3 rounded-lg p-3 hover:bg-gray-100 dark:hover:bg-white/5">
                  <NotificationRow item={item} />
                </DropdownMenuItem>
                <DropdownMenuSeparator className="my-0.5 bg-gray-100 last-of-type:hidden dark:bg-gray-700" />
              </Fragment>
            ))}
          </div>
        </ScrollArea>}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
