"use client";

import { cn } from "@/utils/cn";
import {
  notificationToneClass,
  presentNotification,
} from "../notificationPresentation";
import { notificationIcon } from "./notificationIcons";

export function NotificationKindMark({ type, compact = false }) {
  const view = presentNotification(type);
  const Icon = notificationIcon(view.icon);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 rounded-md font-medium",
        compact ? "px-1 py-0.5 text-[10px] leading-none" : "px-1.5 py-0.5 text-xs",
        notificationToneClass(view.tone),
      )}
    >
      <Icon className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} aria-hidden />
      <span>{view.label}</span>
    </span>
  );
}
