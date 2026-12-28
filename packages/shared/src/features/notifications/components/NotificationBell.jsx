"use client";

import { useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { startNavigationIntent } from "@/components/navigation/navigationIntentStore";
import { useCurrentUser } from "@/features/auth/model/authSlice";
import {
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from "@/features/notifications/api/notificationsApi";
import { connectChatSocket } from "@/features/chat/chatSocketClient";
import { qk } from "@/app/query/queryKeys";
import { useQueryClient } from "@tanstack/react-query";
import { cn } from "@/utils/cn";
import { NotificationEmptyState } from "./NotificationEmptyState";
import { NotificationRow } from "./NotificationRow";
import { slipNotificationAction } from "../slipNotificationOpen";
import { openLttpIssueSlipPdfInTab } from "@/pages/lttpNhapXuat/lttpIssueSlipPdfOpen";
import { notifyError } from "@/services/notify";

function safeAppHref(href) {
  const value = String(href || "").trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/thong-bao";
  }
  return value;
}

export function NotificationBell() {
  const user = useCurrentUser();
  const router = useRouter();
  const queryClient = useQueryClient();
  const panelRef = useRef(null);
  const [open, setOpen] = useState(false);
  const query = useNotificationsQuery({ skip: !user?.id });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAll] = useMarkAllNotificationsReadMutation();
  const items = query.data?.items || [];
  const unreadCount = query.data?.unreadCount || 0;

  useEffect(() => {
    if (!user?.id) return undefined;
    const socket = connectChatSocket();
    if (!socket) return undefined;
    function onNew() {
      queryClient.invalidateQueries({ queryKey: qk.notifications.root });
    }
    socket.on("notification:new", onNew);
    return () => {
      socket.off("notification:new", onNew);
    };
  }, [user?.id, queryClient]);

  useEffect(() => {
    function handleClickOutside(event) {
      if (panelRef.current && !panelRef.current.contains(event.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  if (!user) {
    return null;
  }

  function openItem(item) {
    const action = slipNotificationAction(item);
    if (action.kind === "pdf") {
      const tab = window.open("about:blank", "_blank");
      if (!item.isRead) {
        void markRead(item.id).unwrap().catch(() => {});
      }
      setOpen(false);
      void openLttpIssueSlipPdfInTab(action.slipId, { targetWindow: tab });
      return;
    }
    if (action.kind === "deleted") {
      if (!item.isRead) {
        void markRead(item.id).unwrap().catch(() => {});
      }
      setOpen(false);
      notifyError("Phiếu đã bị xóa");
      return;
    }
    if (!item.isRead) {
      void markRead(item.id).unwrap().catch(() => {});
    }
    setOpen(false);
    startNavigationIntent();
    router.push(safeAppHref(item.href));
  }

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        aria-label="Thông báo"
        aria-expanded={open}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground transition-colors duration-150 hover:bg-secondary hover:text-secondary-foreground max-lg:h-11 max-lg:w-11"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="h-5 w-5" aria-hidden />
        {unreadCount > 0 ? (
          <span className="absolute -right-0.5 -top-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        ) : null}
      </button>
      <span className="sr-only" role="status" aria-atomic="true">
        {unreadCount > 0 ? `${unreadCount} thông báo chưa đọc` : "Không có thông báo chưa đọc"}
      </span>

      <div
        data-local-scroll="true"
        className={cn(
          "absolute right-0 top-[calc(100%+0.75rem)] z-30 w-[min(22rem,calc(100vw-2rem))] rounded-xl border bg-card p-3 shadow-float transition duration-150",
          "max-lg:fixed max-lg:left-2 max-lg:right-2 max-lg:top-[4.5rem] max-lg:w-auto",
          open
            ? "pointer-events-auto translate-y-0 opacity-100"
            : "pointer-events-none -translate-y-2 opacity-0",
        )}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold">Thông báo</p>
          {unreadCount > 0 ? (
            <button
              type="button"
              className="text-xs text-primary max-lg:min-h-11"
              onClick={() => markAll()}
            >
              Đọc hết
            </button>
          ) : null}
        </div>
        <div
          data-local-scroll="true"
          className="max-h-80 space-y-1 overflow-y-auto overscroll-contain"
        >
          {query.isError ? (
            <p className="px-2 py-3 text-sm text-destructive">Không tải được thông báo.</p>
          ) : null}
          {!query.isLoading && !query.isError && items.length === 0 ? (
            <NotificationEmptyState compact />
          ) : null}
          {items.map((item) => (
            <NotificationRow key={item.id} item={item} compact onOpen={openItem} />
          ))}
        </div>
        <Link
          href="/thong-bao"
          className="mt-2 flex min-h-11 items-center justify-center text-sm text-primary lg:min-h-0 lg:py-1"
          onClick={() => setOpen(false)}
        >
          Xem tất cả
        </Link>
      </div>
    </div>
  );
}
