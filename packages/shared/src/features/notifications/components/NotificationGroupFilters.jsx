"use client";

import { cn } from "@/utils/cn";
import { visibleNotificationGroups } from "../notificationPresentation";
import { notificationIcon } from "./notificationIcons";

export function NotificationGroupFilters({ items, value, onChange }) {
  const groups = visibleNotificationGroups(items);
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Lọc thông báo">
      {groups.map((group) => {
        const Icon = notificationIcon(group.icon);
        const pressed = value === group.id;
        return (
          <button
            key={group.id}
            type="button"
            role="radio"
            aria-checked={pressed}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-sm lg:min-h-9",
              pressed
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-secondary",
            )}
            onClick={() => onChange(group.id)}
          >
            <Icon className="h-3.5 w-3.5" aria-hidden />
            {group.label}
          </button>
        );
      })}
    </div>
  );
}
