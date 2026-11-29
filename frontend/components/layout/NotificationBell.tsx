"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, FileText, AlertCircle, CheckCircle } from "lucide-react";
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationRead,
  markAllNotificationsRead,
} from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import type { Notification } from "@/types";

const POLL_INTERVAL_MS = 30_000;

function getNotificationIcon(type: string) {
  switch (type) {
    case "processing_success":
      return <CheckCircle className="h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />;
    case "processing_failure":
      return <AlertCircle className="h-4 w-4 shrink-0 text-red-400" aria-hidden="true" />;
    case "duplicate_found":
      return <AlertCircle className="h-4 w-4 shrink-0 text-purple-400" aria-hidden="true" />;
    case "review_required":
      return <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />;
    case "workflow_triggered":
      return <FileText className="h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />;
    default:
      return <FileText className="h-4 w-4 shrink-0 text-white/60" aria-hidden="true" />;
  }
}

export function NotificationBell() {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [markingAll, setMarkingAll] = useState(false);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const data = await getUnreadNotificationCount();
      setUnreadCount(data.count);
    } catch {
      // Silently ignore polling errors so top bar remains stable
    }
  }, []);

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const items = await getNotifications();
      setNotifications(items);
      setUnreadCount(items.filter((item) => !item.is_read).length);
    } catch {
      // Silently ignore fetch errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    const pollUnreadCount = () => {
      getUnreadNotificationCount()
        .then((data) => {
          if (!cancelled) {
            setUnreadCount(data.count);
          }
        })
        .catch(() => {
          // Silently ignore polling errors so top bar remains stable
        });
    };

    pollUnreadCount();
    const intervalId = setInterval(pollUnreadCount, POLL_INTERVAL_MS);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;

    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleToggle = () => {
    const nextOpen = !isOpen;
    setIsOpen(nextOpen);
    if (nextOpen) {
      void fetchNotifications();
    }
  };

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.is_read) {
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === notification.id ? { ...item, is_read: true } : item
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        await markNotificationRead(notification.id);
      } catch {
        void fetchUnreadCount();
      }
    }

    setIsOpen(false);
    if (notification.document_id) {
      router.push(`/documents/${notification.document_id}`);
    }
  };

  const handleMarkAllRead = async () => {
    if (unreadCount === 0 || markingAll) return;

    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, is_read: true }))
      );
      setUnreadCount(0);
    } catch {
      // Keep existing state on error
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        aria-expanded={isOpen}
        aria-haspopup="true"
        className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03] text-white/60 transition-colors hover:border-white/[0.15] hover:bg-white/[0.06] hover:text-white"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Notifications panel"
          className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-xl border border-white/10 bg-[#1a1a1f] shadow-2xl shadow-black/60 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-white">
                Notifications
              </span>
              {unreadCount > 0 && (
                <span className="rounded-full bg-red-500/20 px-2 py-0.5 text-[11px] font-medium text-red-400">
                  {unreadCount} new
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={unreadCount === 0 || markingAll}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-400 transition-colors hover:bg-white/[0.06] hover:text-indigo-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark all read</span>
            </button>
          </div>

          <div className="max-h-96 divide-y divide-white/[0.06] overflow-y-auto">
            {loading && notifications.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-white/40">
                Loading notifications…
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-4 py-8 text-center">
                <Bell className="h-6 w-6 text-white/20" aria-hidden="true" />
                <p className="text-xs text-white/40">No notifications yet</p>
              </div>
            ) : (
              notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  role="menuitem"
                  onClick={() => void handleNotificationClick(notification)}
                  className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-white/[0.05] ${
                    notification.is_read ? "bg-transparent" : "bg-white/[0.03]"
                  }`}
                >
                  <div className="mt-0.5">
                    {getNotificationIcon(notification.notification_type)}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`truncate text-xs font-bold ${
                          notification.is_read ? "text-white/75" : "text-white"
                        }`}
                      >
                        {notification.title}
                      </span>
                      <span className="shrink-0 text-[11px] text-white/40">
                        {timeAgo(notification.created_at)}
                      </span>
                    </div>

                    <p className="mt-0.5 truncate text-xs text-white/60">
                      {notification.message}
                    </p>
                  </div>

                  {!notification.is_read && (
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-400"
                      aria-label="Unread"
                    />
                  )}
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
