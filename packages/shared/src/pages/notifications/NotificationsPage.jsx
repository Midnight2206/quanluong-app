"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { startNavigationIntent } from "@/components/navigation/navigationIntentStore";
import { useCurrentUser, useHasPermission } from "@/features/auth/model/authSlice";
import { PERMISSIONS } from "@/features/permissions/constants/permissions";
import {
  useBroadcastNotificationMutation,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
  useNotificationsQuery,
} from "@/features/notifications/api/notificationsApi";
import { useGetUnitsQuery } from "@/features/units/api/unitsApi";
import { fieldClass } from "@/utils/fieldClass";
import { notifyError, notifySuccess } from "@/services/notify";
import { cn } from "@/utils/cn";
import { filterNotificationsByGroup } from "@/features/notifications/notificationPresentation";
import { NotificationEmptyState } from "@/features/notifications/components/NotificationEmptyState";
import { NotificationGroupFilters } from "@/features/notifications/components/NotificationGroupFilters";
import { NotificationRow } from "@/features/notifications/components/NotificationRow";
import { slipNotificationAction } from "@/features/notifications/slipNotificationOpen";
import { openLttpIssueSlipPdfInTab } from "@/pages/lttpNhapXuat/lttpIssueSlipPdfOpen";

function safeAppHref(href) {
  const value = String(href || "").trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/thong-bao";
  }
  return value;
}

export function NotificationsPage() {
  const user = useCurrentUser();
  const router = useRouter();
  const canBroadcast = useHasPermission(PERMISSIONS.NOTIFICATIONS_BROADCAST);
  const isSuperadmin = user?.type?.name === "superadmin";
  const isUnitAdmin = user?.type?.name === "admin";
  const showComposer = Boolean(canBroadcast && (isSuperadmin || isUnitAdmin));
  const query = useNotificationsQuery({ skip: !user?.id });
  const [markRead] = useMarkNotificationReadMutation();
  const [markAll] = useMarkAllNotificationsReadMutation();
  const [broadcast, broadcastState] = useBroadcastNotificationMutation();
  const unitsQuery = useGetUnitsQuery(undefined, { skip: !isSuperadmin });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [allUnits, setAllUnits] = useState(true);
  const [unitIds, setUnitIds] = useState([]);
  const [groupId, setGroupId] = useState("all");
  const items = query.data?.items || [];
  const visibleItems = useMemo(
    () => filterNotificationsByGroup(items, groupId),
    [items, groupId],
  );
  const unreadCount = query.data?.unreadCount || 0;
  const units = useMemo(() => {
    const raw = unitsQuery.data;
    if (Array.isArray(raw)) return raw;
    if (Array.isArray(raw?.items)) return raw.items;
    return [];
  }, [unitsQuery.data]);

  function openItem(item) {
    const action = slipNotificationAction(item);
    if (action.kind === "pdf") {
      const tab = window.open("about:blank", "_blank");
      if (!item.isRead) {
        void markRead(item.id).unwrap().catch(() => {});
      }
      void openLttpIssueSlipPdfInTab(action.slipId, { targetWindow: tab });
      return;
    }
    if (action.kind === "deleted") {
      if (!item.isRead) {
        void markRead(item.id).unwrap().catch(() => {});
      }
      notifyError("Phiếu đã bị xóa");
      return;
    }
    if (!item.isRead) {
      void markRead(item.id).unwrap().catch(() => {});
    }
    startNavigationIntent();
    router.push(safeAppHref(item.href));
  }

  async function sendBroadcast(event) {
    event.preventDefault();
    if (isSuperadmin && !allUnits && unitIds.length === 0) {
      notifyError("Chọn đơn vị nhận");
      return;
    }
    try {
      await broadcast({
        title,
        body,
        allUnits: isSuperadmin ? allUnits : false,
        unitIds: isSuperadmin && !allUnits ? unitIds : undefined,
      }).unwrap();
      setTitle("");
      setBody("");
      notifySuccess("Đã gửi");
    } catch (error) {
      notifyError(error?.data?.message || "Không gửi được");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4">
      <div className="flex items-center justify-between gap-2">
        <h1 className="text-lg font-semibold">Thông báo</h1>
        {unreadCount > 0 ? (
          <Button type="button" variant="ghost" className="max-lg:min-h-11" onClick={() => markAll()}>
            Đọc hết
          </Button>
        ) : null}
      </div>

      {showComposer ? (
        <form className="space-y-3 rounded-xl border bg-card p-3" onSubmit={sendBroadcast}>
          <input
            className={cn(fieldClass, "max-lg:text-base")}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={191}
            required
            aria-label="Tiêu đề"
            placeholder="Tiêu đề"
          />
          <textarea
            className={cn(fieldClass, "min-h-24 max-lg:text-base")}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            maxLength={500}
            required
            aria-label="Nội dung"
            placeholder="Nội dung"
          />
          {isSuperadmin ? (
            <div className="space-y-2">
              <label className="flex min-h-11 items-center gap-2 text-sm lg:min-h-0">
                <input
                  type="checkbox"
                  checked={allUnits}
                  onChange={(event) => setAllUnits(event.target.checked)}
                />
                Toàn hệ thống
              </label>
              {!allUnits ? (
                <select
                  multiple
                  className={cn(fieldClass, "min-h-32 max-lg:text-base")}
                  aria-label="Đơn vị nhận"
                  value={unitIds.map(String)}
                  onChange={(event) =>
                    setUnitIds([...event.target.selectedOptions].map((option) => Number(option.value)))
                  }
                >
                  {units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </div>
          ) : null}
          <Button type="submit" className="max-lg:min-h-11" disabled={broadcastState.isLoading}>
            Gửi
          </Button>
        </form>
      ) : null}

      {query.isError ? <p className="text-sm text-destructive">Không tải được thông báo.</p> : null}

      <NotificationGroupFilters items={items} value={groupId} onChange={setGroupId} />

      {!query.isLoading && !query.isError && items.length === 0 ? (
        <NotificationEmptyState />
      ) : null}
      {!query.isLoading && !query.isError && items.length > 0 && visibleItems.length === 0 ? (
        <p className="text-sm text-muted-foreground">Không có thông báo trong nhóm này.</p>
      ) : null}

      <ul className="space-y-2">
        {visibleItems.map((item) => (
          <li key={item.id}>
            <NotificationRow item={item} onOpen={openItem} />
          </li>
        ))}
      </ul>
    </div>
  );
}
