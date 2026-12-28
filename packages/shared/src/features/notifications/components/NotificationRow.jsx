"use client";

import { cn } from "@/utils/cn";
import { NotificationKindMark } from "./NotificationKindMark";

export function notificationRowClass(isRead, { compact = false } = {}) {
  if (isRead) {
    return compact
      ? "bg-transparent text-foreground hover:bg-secondary"
      : "border-border bg-card text-card-foreground hover:bg-secondary/70";
  }
  return compact
    ? "bg-primary/30 text-foreground hover:bg-primary/35"
    : "border-primary/60 bg-primary/25 text-foreground hover:bg-primary/30";
}

export function NotificationRow({ item, onOpen, compact = false }) {
  return (
    <button
      type="button"
      className={cn(
        "flex w-full items-start text-left max-lg:min-h-11",
        compact ? "gap-2 rounded-md px-2 py-2" : "gap-3 rounded-xl border p-3",
        notificationRowClass(item.isRead, { compact }),
      )}
      onClick={() => onOpen(item)}
    >
      <span className="mt-0.5">
        <NotificationKindMark type={item.type} compact={compact} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
        <span
          className={cn(
            "block text-foreground/80",
            compact ? "truncate text-xs" : "text-sm",
          )}
        >
          {item.message}
        </span>
      </span>
      {!item.isRead ? (
        <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" aria-hidden />
      ) : null}
      {!item.isRead ? <span className="sr-only">Chưa đọc</span> : null}
    </button>
  );
}
