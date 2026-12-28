"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { startNavigationIntent } from "@/components/navigation/navigationIntentStore";
import { UnitPathBreadcrumb } from "@/components/common/UnitPathBreadcrumb";
import { Card, CardContent } from "@/components/ui/Card";
import { useCurrentUser, useHasPermission } from "@/features/auth/model/authSlice";
import { DASHBOARD_LTTP_SUB_ACCESS_KEY } from "@/features/route-access/routeAccessRegistry";
import { PERMISSIONS } from "@/features/permissions/constants/permissions";
import { useClientPersist } from "@/lib/clientPersist/ClientPersistenceProvider.jsx";
import {
  readPersistedNavTab,
  readRawPersistedNavTab,
  resolveRawPersistedNavTab,
  useSyncPersistedNavTabFromRoute,
} from "@/hooks/usePersistedNavTab";
import { RouteApiGuard } from "@/hocs/RouteApiGuard";
import { AdminJobTitlesPanel } from "@/pages/dashboard/admin/AdminJobTitlesPanel";
import { AdminLttpPanel } from "@/pages/dashboard/admin/AdminLttpPanel";
import { AdminPendingRegistrationsPanel } from "@/pages/dashboard/admin/AdminPendingRegistrationsPanel";
import { SuperadminPermissionMatrixPanel } from "@/pages/dashboard/superadmin/SuperadminPermissionMatrixPanel";
import { SuperadminUnitsPanel } from "@/pages/dashboard/superadmin/SuperadminUnitsPanel";
import { SuperadminMealAllowanceRatesPanel } from "@/pages/dashboard/superadmin/SuperadminMealAllowanceRatesPanel";
import { SuperadminBackupPanel } from "@/pages/dashboard/superadmin/SuperadminBackupPanel";
import { SuperadminInfraPanel } from "@/pages/dashboard/superadmin/SuperadminInfraPanel";
import { SuperadminBaProfilesPanel } from "@/pages/dashboard/superadmin/SuperadminBaProfilesPanel";
import { SuperadminChungTuPdfTemplatesPanel } from "@/pages/dashboard/superadmin/SuperadminChungTuPdfTemplatesPanel";
import { SuperadminUsersPanel } from "@/pages/dashboard/superadmin/SuperadminUsersPanel";
import { AdminAuditLogsPanel } from "@/pages/dashboard/admin/AdminAuditLogsPanel";
import { cn } from "@/utils/cn";
import {
  DASHBOARD_LTTP_SUB_PATHS,
  LTTP_SUB_ORDER,
  isLttpCommodityIdParam,
  resolveLttpDashboardRedirect,
} from "@/pages/dashboard/lttpDashboardRoutes";

const dashboardCard = "space-y-2 !p-3 sm:!p-4";

function dashboardPrimaryRedirectTarget(raw) {
  const isValid = raw && /^[a-z0-9-]+$/.test(raw) && raw.length <= 64;
  // Vào `/dashboard` gốc: không khôi phục thẳng tab «Bảng giá LTTP» (lttp) — tránh nhầm với màn Nhập xuất LTTP trên menu.
  return isValid && raw !== "lttp" && raw !== "users" ? raw : "units";
}

/** Khôi phục tab dashboard cấp 1 đã lưu (mặc định «units»). */
export function DashboardIndexRedirect() {
  const router = useRouter();
  const { userId, ready: persistReady } = useClientPersist();

  useEffect(() => {
    const persistId = "dashboard.primary";
    let cancelled = false;

    const go = (raw) => {
      if (cancelled) {
        return;
      }
      startNavigationIntent();
      router.replace(`/dashboard/${dashboardPrimaryRedirectTarget(raw)}`);
    };

    const sessionRaw = readRawPersistedNavTab(persistId);
    if (sessionRaw != null && sessionRaw !== "") {
      go(sessionRaw);
      return undefined;
    }
    if (!persistReady) {
      return undefined;
    }

    void resolveRawPersistedNavTab(persistId, userId).then((raw) => go(raw));
    return () => {
      cancelled = true;
    };
  }, [userId, persistReady, router]);

  return <p className="text-xs text-muted-foreground">Đang mở bảng điều khiển…</p>;
}

export function DashboardUnitsPage() {
  return <SuperadminUnitsPanel />;
}

export function DashboardUsersPage() {
  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <SuperadminUsersPanel />
    </div>
  );
}

export function DashboardPendingRegistrationsPage() {
  return (
    <div className="flex min-h-[12rem] flex-1 flex-col overflow-hidden">
      <AdminPendingRegistrationsPanel />
    </div>
  );
}

export function DashboardJobTitlesPage() {
  return (
    <div className="flex min-h-0 flex-1 flex-col pb-1">
      <AdminJobTitlesPanel />
    </div>
  );
}

export function DashboardLttpGroupsPage() {
  const user = useCurrentUser();
  return (
    <div className="min-w-0">
      <AdminLttpPanel user={user} groupsOnly />
    </div>
  );
}

export function DashboardReportsPage() {
  return (
    <Card className="shadow-soft">
      <CardContent className={cn(dashboardCard)}>
        <p className="text-xs font-medium sm:text-sm">Báo cáo (sắp có)</p>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Nhập xuất, tồn và chỉ tiêu sau khi tích hợp báo cáo.
        </p>
      </CardContent>
    </Card>
  );
}

export function DashboardAnalyticsPage() {
  return (
    <Card className="shadow-soft">
      <CardContent className={cn(dashboardCard)}>
        <p className="text-xs font-medium sm:text-sm">Thống kê (sắp có)</p>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Chỉ số đơn vị, tài khoản hoạt động khi backend sẵn sàng.
        </p>
      </CardContent>
    </Card>
  );
}

export function DashboardPermissionMatrixPage() {
  return <SuperadminPermissionMatrixPanel />;
}

export { DashboardPermissionDescriptionsRoute as DashboardPermissionDescriptionsPage } from "@/pages/dashboard/DashboardPermissionDescriptionsRoute";

export function DashboardMealAllowanceRatesPage() {
  return (
    <div className="min-w-0">
      <SuperadminMealAllowanceRatesPanel />
    </div>
  );
}

export function DashboardBackupPage() {
  return (
    <div className="min-w-0">
      <SuperadminBackupPanel />
    </div>
  );
}

export function DashboardInfraPage() {
  return (
    <div className="min-w-0">
      <SuperadminInfraPanel />
    </div>
  );
}

export function DashboardBaProfilesPage() {
  return (
    <div className="min-w-0">
      <SuperadminBaProfilesPanel />
    </div>
  );
}

export function DashboardChungTuPdfTemplatesPage() {
  return (
    <div className="min-w-0">
      <SuperadminChungTuPdfTemplatesPanel />
    </div>
  );
}

export function DashboardSettingsPage() {
  return (
    <Card className="shadow-soft">
      <CardContent className={cn(dashboardCard)}>
        <p className="text-xs font-medium sm:text-sm">Cấu hình hệ thống (sắp có)</p>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
          Tham số hệ thống, nhật ký truy cập và công cụ vận hành.
        </p>
      </CardContent>
    </Card>
  );
}

export function DashboardLttpIndexRedirect() {
  const router = useRouter();
  const canManageLttpGroups = useHasPermission(PERMISSIONS.LTTP_GROUPS_MANAGE);
  const canCRead = useHasPermission(PERMISSIONS.LTTP_COMMODITIES_READ);
  const canPRead = useHasPermission(PERMISSIONS.LTTP_PRICES_READ);
  const canPWrite = useHasPermission(PERMISSIONS.LTTP_PRICES_WRITE);

  const allowedSubIds = useMemo(() => {
    const show = {
      "food-groups": canManageLttpGroups,
      commodities: canCRead,
      suppliers: canCRead,
      newtable: canPRead && canPWrite,
      import: canPRead && canPWrite,
    };
    return LTTP_SUB_ORDER.filter((id) => show[id]);
  }, [canManageLttpGroups, canCRead, canPRead, canPWrite]);

  const allowedKey = allowedSubIds.join("|");

  useEffect(() => {
    if (!allowedSubIds.length) {
      startNavigationIntent();
      router.replace("/dashboard/lttp/commodities");
      return;
    }
    const stored = readPersistedNavTab("dashboard.lttp.sub", allowedSubIds);
    const sub = stored ?? allowedSubIds[0];
    startNavigationIntent();
    router.replace(`/dashboard/lttp/${sub}`);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- bỏ qua router + allowedSubIds (đã gói bằng allowedKey)
  }, [allowedKey]);

  return <p className="text-xs text-muted-foreground">Đang mở tab LTTP…</p>;
}

export function DashboardLttpTabPage() {
  const params = useParams();
  const searchParams = useSearchParams();
  const rawSub = params?.lttpSub;
  const lttpSub = Array.isArray(rawSub) ? rawSub[0] : rawSub;
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;
  const user = useCurrentUser();
  const canPickLttpUnit = useHasPermission(PERMISSIONS.UNITS_READ);
  const isItemRoute = isLttpCommodityIdParam(lttpSub);
  const legacyRedirect = resolveLttpDashboardRedirect({
    sub: lttpSub,
    commodityId: searchParams?.get("commodityId"),
  });
  const subGuardKey = isItemRoute
    ? "dashboard-lttp-item"
    : lttpSub
      ? DASHBOARD_LTTP_SUB_ACCESS_KEY[lttpSub]
      : null;

  useSyncPersistedNavTabFromRoute(
    "dashboard.lttp.sub",
    DASHBOARD_LTTP_SUB_PATHS,
    isItemRoute || legacyRedirect ? null : lttpSub,
  );

  useEffect(() => {
    if (!legacyRedirect) {
      return;
    }
    startNavigationIntent();
    routerRef.current.replace(legacyRedirect);
  }, [legacyRedirect]);

  const onSubNavigate = useCallback((id, opts) => {
    const path = `/dashboard/lttp/${id}`;
    const r = routerRef.current;
    startNavigationIntent();
    if (opts?.replace) {
      r.replace(path);
    } else {
      r.push(path);
    }
  }, []);

  if (!user) {
    return null;
  }

  if (legacyRedirect) {
    return <p className="text-xs text-muted-foreground">Đang mở mặt hàng…</p>;
  }

  return (
    <RouteApiGuard routeAccessKey={subGuardKey}>
      <div className="min-w-0">
        <AdminLttpPanel
          user={user}
          allowUnitPick={canPickLttpUnit}
          routeSub={isItemRoute ? null : lttpSub}
          itemCommodityId={isItemRoute ? Number(lttpSub) : null}
          onSubNavigate={onSubNavigate}
        />
      </div>
    </RouteApiGuard>
  );
}

export function DashboardAuditLogsPage() {
  return (
    <div className="min-w-0">
      <AdminAuditLogsPanel />
    </div>
  );
}
