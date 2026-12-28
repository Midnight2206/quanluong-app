"use client";

import { useCallback, useMemo, useState, useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Card, CardContent } from "@/components/ui/Card";
import { useCurrentUser, useHasPermission } from "@/features/auth/model/authSlice";
import { PERMISSIONS } from "@/features/permissions/constants/permissions";
import { useGetUnitsQuery } from "@/features/units/api/unitsApi";
import { TabPanel } from "@/components/common/TabPanel";
import { useSyncPersistedNavTabFromRoute, writePersistedNavTab } from "@/hooks/usePersistedNavTab";
import { cn } from "@/utils/cn";
import { toSortedCopy } from "@/utils/toSortedCopy";
import { LttpPhieuXuatTab } from "./LttpPhieuXuatTab";
import { LttpLichSuXuatTab } from "./LttpLichSuXuatTab";
import { LttpOrderingTab } from "./LttpOrderingTab";
import { LttpSignatureSettingsTab } from "./LttpSignatureSettingsTab";
import { LttpNhapXuatSettingsTab } from "./LttpNhapXuatSettingsTab";

const LTTP_TAB_PERSIST_ID = "lttp-nhap-xuat";
/** Khớp thư mục `app/.../lttp-nhap-xuat/ordering-lttp/` */
const LTTP_ORDER_TAB_ID = "ordering-lttp";
const LTTP_ORDERING_ROUTE_PATH = "/lttp-nhap-xuat/ordering-lttp";
/** Khớp thư mục `app/.../lttp-nhap-xuat/cai-dat/` */
const LTTP_SETTINGS_TAB_ID = "cai-dat";
const LTTP_SETTINGS_ROUTE_PATH = "/lttp-nhap-xuat/cai-dat";
const LTTP_ROUTE_TAB_PATH = {
  [LTTP_ORDER_TAB_ID]: LTTP_ORDERING_ROUTE_PATH,
  [LTTP_SETTINGS_TAB_ID]: LTTP_SETTINGS_ROUTE_PATH,
};

function forcedTabIdFromPath(pathname) {
  if (pathname === LTTP_ORDERING_ROUTE_PATH || pathname.endsWith("/ordering-lttp")) {
    return LTTP_ORDER_TAB_ID;
  }
  if (pathname === LTTP_SETTINGS_ROUTE_PATH || pathname.endsWith("/cai-dat")) {
    return LTTP_SETTINGS_TAB_ID;
  }
  return null;
}

function sortUnitsByPath(units) {
  return toSortedCopy(units || [], (a, b) => (a.path || "").localeCompare(b.path || ""));
}

/** Khớp `getSubtreeUnitIds` BE: gốc + mọi đơn vị có `path` bắt đầu bằng prefix của path gốc */
function normalizePathPrefix(path) {
  if (!path) return "";
  return path.endsWith("/") ? path : `${path}/`;
}

function unitsWithinSubtree(allUnits, rootId) {
  if (rootId == null || !allUnits?.length) return [];
  const root = allUnits.find((u) => Number(u.id) === Number(rootId));
  if (!root) {
    return [{ id: rootId, name: `Đơn vị #${rootId}` }];
  }
  const pref = normalizePathPrefix(root.path || "");
  if (!pref) {
    return allUnits.filter((u) => Number(u.id) === Number(rootId));
  }
  return allUnits.filter(
    (u) =>
      Number(u.id) === Number(rootId) ||
      (typeof u.path === "string" && u.path.startsWith(pref)),
  );
}

export function LttpNhapXuatPage() {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const forcedRouteTabId = forcedTabIdFromPath(pathname);
  const searchParams = useSearchParams();
  const slipTab = searchParams?.get("tab");

  const user = useCurrentUser();
  const canRead = useHasPermission(PERMISSIONS.LTTP_ISSUE_SLIPS_READ);
  const canWrite = useHasPermission(PERMISSIONS.LTTP_ISSUE_SLIPS_WRITE);
  const isNvql = user?.type?.name === "nvql";
  const canEditApprover =
    user?.type?.name === "admin" || user?.type?.name === "superadmin";
  const canPickUnits = useHasPermission(PERMISSIONS.UNITS_READ);

  const { data: unitsData } = useGetUnitsQuery(undefined, { skip: !canPickUnits });
  const units = unitsData ?? [];
  const sortedUnits = useMemo(() => sortUnitsByPath(units), [units]);

  /** Đơn vị cấp phát = đơn vị của user — không cho chọn / viết hộ cấp dưới. */
  const ownUnitId = user?.unit?.id != null ? Number(user.unit.id) : null;
  const effectiveUnitId = ownUnitId;

  const [editingSlip, setEditingSlip] = useState(null);
  const [tabRemountKey, setTabRemountKey] = useState(0);
  const [isToolbarCompact, setIsToolbarCompact] = useState(false);
  /** Đang rời route tab → nhả forcedActiveTabId + dừng sync route ghi đè tab đích. */
  const [leavingForcedRoute, setLeavingForcedRoute] = useState(false);
  const toolbarSentinelRef = useRef(null);

  useEffect(() => {
    if (!forcedRouteTabId) {
      setLeavingForcedRoute(false);
    }
  }, [forcedRouteTabId]);

  useEffect(() => {
    const sentinel = toolbarSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") {
      return undefined;
    }
    const scrollOwner = sentinel.closest("[data-page-scroll-owner]");
    const observer = new IntersectionObserver(
      ([entry]) => setIsToolbarCompact(!entry.isIntersecting),
      { root: scrollOwner, threshold: 0, rootMargin: "-1px 0px 0px" },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [effectiveUnitId]);

  const handleRequestEditSlip = useCallback((slip) => {
    if (!slip) {
      return;
    }
    writePersistedNavTab(LTTP_TAB_PERSIST_ID, "phieu-xuat");
    setEditingSlip(slip);
    setTabRemountKey((k) => k + 1);
    if (forcedRouteTabId) {
      setLeavingForcedRoute(true);
      router.push("/lttp-nhap-xuat");
    }
  }, [forcedRouteTabId, router]);

  const handleCancelEditSlip = useCallback(() => {
    writePersistedNavTab(LTTP_TAB_PERSIST_ID, "lich-su");
    setEditingSlip(null);
    setTabRemountKey((k) => k + 1);
    if (forcedRouteTabId) {
      setLeavingForcedRoute(true);
      router.push("/lttp-nhap-xuat");
    }
  }, [forcedRouteTabId, router]);

  const handleNhapXuatTabNavigate = useCallback(
    (id) => {
      const routePath = LTTP_ROUTE_TAB_PATH[id];
      if (routePath) {
        setLeavingForcedRoute(false);
        if (forcedRouteTabId !== id) {
          router.push(routePath);
        }
        return;
      }
      // Từ route tab → tab khác: ghi tab đích trước, nhả force, rồi mới đổi URL.
      // Không làm vậy thì forcedActiveTabId + sync route giữ tab cũ → phải bấm 2 lần.
      if (forcedRouteTabId) {
        setLeavingForcedRoute(true);
        writePersistedNavTab(LTTP_TAB_PERSIST_ID, id);
        router.push("/lttp-nhap-xuat");
      }
    },
    [router, forcedRouteTabId],
  );

  useSyncPersistedNavTabFromRoute(
    LTTP_TAB_PERSIST_ID,
    ["phieu-xuat", "lich-su", "chu-ky", LTTP_SETTINGS_TAB_ID, LTTP_ORDER_TAB_ID],
    forcedRouteTabId && !leavingForcedRoute ? forcedRouteTabId : undefined,
  );

  /** Danh sách đơn vị nhận / bulk config: nhánh của đơn vị user (không dùng để chọn kho viết phiếu). */
  const unitsInOwnSubtree = useMemo(() => {
    if (ownUnitId == null) {
      return [];
    }
    const rows = unitsWithinSubtree(sortedUnits, ownUnitId);
    const sorted = sortUnitsByPath(rows);
    if (sorted.length > 0) {
      return sorted;
    }
    return [{ id: ownUnitId, name: user?.unit?.name ?? `Đơn vị #${ownUnitId}` }];
  }, [ownUnitId, sortedUnits, user?.unit?.name]);

  const unitLabel = useMemo(() => {
    if (effectiveUnitId == null) {
      return null;
    }
    if (user?.unit?.id != null && Number(user.unit.id) === Number(effectiveUnitId)) {
      return user.unit.name ?? `#${effectiveUnitId}`;
    }
    return sortedUnits.find((u) => Number(u.id) === Number(effectiveUnitId))?.name ?? `#${effectiveUnitId}`;
  }, [effectiveUnitId, sortedUnits, user?.unit]);

  if (!canRead) {
    return (
      <p className="text-xs text-muted-foreground">
        Bạn chưa có quyền <span className="font-mono">lttp.issue-slips.read</span> — không thể mở Nhập xuất LTTP.
      </p>
    );
  }

  return (
    <section className="min-w-0 pb-6 print:hidden">
      {effectiveUnitId != null ? (
        <>
          <div ref={toolbarSentinelRef} className="h-px" aria-hidden />
          <div
            data-sticky-level="0"
            data-toolbar-compact={isToolbarCompact ? "true" : "false"}
            className={cn(
              "unified-sticky-surface mb-3 grid min-w-0 gap-3 rounded-xl border border-border/80 bg-background/95 shadow-sm transition-[padding,gap,border-radius] duration-200",
              isToolbarCompact
                ? "grid-cols-1 p-1.5 sm:p-2"
                : "p-3 sm:grid-cols-2 sm:items-end lg:grid-cols-[minmax(18rem,1fr)_auto]",
            )}
          >
            <div
              className={cn(
                "min-w-0 space-y-1",
                isToolbarCompact
                  ? "w-full sm:max-w-sm xl:max-w-md"
                  : "sm:col-span-2 lg:col-span-1 lg:max-w-md",
              )}
            >
              <p
                className={cn(
                  "text-[10px] font-semibold uppercase tracking-wide text-foreground",
                  isToolbarCompact && "sr-only",
                )}
              >
                Đơn vị cấp phát
              </p>
              <p
                className={cn(
                  "truncate rounded-lg border border-border/60 bg-muted/20 px-3 text-sm font-medium text-foreground",
                  isToolbarCompact ? "h-9 py-1.5 leading-6" : "min-h-10 py-2",
                )}
                title={unitLabel ?? undefined}
              >
                {unitLabel ?? `Đơn vị #${effectiveUnitId}`}
              </p>
            </div>
          </div>
        </>
      ) : null}

      <Card className="shadow-soft">
        <CardContent>
          {effectiveUnitId == null ? (
            <p className="text-xs text-destructive">Chưa có đơn vị làm việc — gán đơn vị cho tài khoản.</p>
          ) : (
            isNvql ? (
              <LttpLichSuXuatTab
                storageUnitId={effectiveUnitId}
                storageUnitName={unitLabel}
                units={[{ id: effectiveUnitId, name: unitLabel ?? `Đơn vị #${effectiveUnitId}` }]}
                canWrite={false}
                recipientLocked
              />
            ) : (
            <TabPanel
              key={tabRemountKey}
              scrollablePanel={false}
              stickyTabList
              stickyTabListLevel={1}
              equalWidthTabs
              persistId={LTTP_TAB_PERSIST_ID}
              defaultTabId="phieu-xuat"
              forcedActiveTabId={
                forcedRouteTabId && !leavingForcedRoute
                  ? forcedRouteTabId
                  : slipTab === "lich-su"
                    ? "lich-su"
                    : undefined
              }
              scrollableTabList
              onTabSelect={handleNhapXuatTabNavigate}
              tabs={[
                {
                  id: "phieu-xuat",
                  label: "Phiếu xuất",
                  panel: (
                    <LttpPhieuXuatTab
                      key={editingSlip ? `edit-${editingSlip.id}` : "create"}
                      selectedUnitId={effectiveUnitId}
                      canWrite={canWrite}
                      unitLabel={unitLabel}
                      units={unitsInOwnSubtree}
                      canPickUnits={canPickUnits}
                      editingSlip={editingSlip}
                      onCancelEdit={handleCancelEditSlip}
                      onUpdated={handleCancelEditSlip}
                    />
                  ),
                },
                {
                  id: "lich-su",
                  label: "Lịch sử xuất kho",
                  panel: (
                    <LttpLichSuXuatTab
                      storageUnitId={effectiveUnitId}
                      storageUnitName={unitLabel}
                      units={unitsInOwnSubtree}
                      canWrite={canWrite}
                      onRequestEdit={handleRequestEditSlip}
                    />
                  ),
                },
                {
                  id: "chu-ky",
                  label: "Cài đặt chữ ký",
                  panel: (
                    <LttpSignatureSettingsTab
                      unitId={effectiveUnitId}
                      canWrite={canWrite}
                      canEditApprover={canEditApprover}
                    />
                  ),
                },
                {
                  id: LTTP_SETTINGS_TAB_ID,
                  label: "Cài đặt",
                  panel: (
                    <LttpNhapXuatSettingsTab
                      unitId={effectiveUnitId}
                      unitLabel={unitLabel}
                      units={unitsInOwnSubtree}
                      canWrite={canWrite}
                    />
                  ),
                },
                {
                  id: LTTP_ORDER_TAB_ID,
                  label: "Đặt hàng",
                  panel: (
                    <LttpOrderingTab effectiveUnitId={effectiveUnitId} storageUnitName={unitLabel ?? ""} />
                  ),
                },
              ]}
            />
            )
          )}
        </CardContent>
      </Card>
    </section>
  );
}
