"use client";

import { useEffect, useMemo } from "react";
import { LayoutDashboard } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCurrentUser, useHasPermission } from "@/features/auth/model/authSlice";
import { PERMISSIONS } from "@/features/permissions/constants/permissions";
import { useRouteAccessByKey } from "@/features/route-access/routeAccessHooks";
import { ClientRedirect } from "@/hocs/ClientRedirect";
import { GuardedNavLink } from "@/hocs/GuardedNavLink";
import { ScrollableHorizontalStrip } from "@/components/common/ScrollableHorizontalStrip";
import { writePersistedNavTab } from "@/hooks/usePersistedNavTab";
import { DASHBOARD_TAB_META } from "@/pages/dashboard/dashboardTabMeta";
import { DashboardLttpTabMenu } from "@/pages/dashboard/DashboardLttpTabMenu";
import { listVisibleLttpDashboardSubtabs } from "@/pages/dashboard/lttpDashboardSubtabs";
import { cn } from "@/utils/cn";
import { SUPERADMIN_PORTAL_CHOOSER_PATH } from "@/utils/postLoginPath";

const TAB_CLASS =
  "relative shrink-0 whitespace-nowrap rounded-t-md px-2.5 py-2.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-h-9 sm:text-sm sm:px-3";

function tabClassName({ isActive }) {
  return cn(
    TAB_CLASS,
    isActive
      ? "text-foreground after:absolute after:inset-x-1 after:-bottom-px after:h-0.5 after:rounded-full after:bg-primary"
      : "text-muted-foreground hover:text-foreground",
  );
}

export function DashboardLayout({ children }) {
  const user = useCurrentUser();
  const byKey = useRouteAccessByKey();
  const pathname = usePathname();
  const canManageLttpGroups = useHasPermission(PERMISSIONS.LTTP_GROUPS_MANAGE);
  const canCRead = useHasPermission(PERMISSIONS.LTTP_COMMODITIES_READ);
  const canPRead = useHasPermission(PERMISSIONS.LTTP_PRICES_READ);
  const canPWrite = useHasPermission(PERMISSIONS.LTTP_PRICES_WRITE);

  const tabMeta = DASHBOARD_TAB_META;

  useEffect(() => {
    const match = pathname.match(/^\/dashboard\/([^/]+)/);
    if (match?.[1]) {
      writePersistedNavTab("dashboard.primary", match[1]);
    }
  }, [pathname]);

  const visibleTabs = useMemo(
    () =>
      tabMeta.filter((tab) => {
        const key = tab.routeAccessKey;
        if (!key) {
          return true;
        }
        return byKey[key] !== "forbidden";
      }),
    [byKey, tabMeta],
  );

  const lttpSubtabs = useMemo(
    () =>
      listVisibleLttpDashboardSubtabs({
        user,
        canManageLttpGroups,
        canCRead,
        canPRead,
        canPWrite,
        routeAccessByKey: byKey,
      }),
    [user, canManageLttpGroups, canCRead, canPRead, canPWrite, byKey],
  );

  if (!user) {
    return <ClientRedirect href="/login" replace />;
  }

  if (user.type?.name === "superadmin") {
    // Cùng host. Không `location.replace` sang origin admin: cookie host-only (Tailscale)
    // không đi theo, cổng kia đá về /login, login lại đẩy /dashboard → vòng lặp.
    return <ClientRedirect href={SUPERADMIN_PORTAL_CHOOSER_PATH} replace />;
  }

  return (
    <div className="min-w-0 space-y-3 pb-6">
      <div data-sticky-level="0" className="unified-sticky-surface space-y-2">
        <header className="flex flex-wrap items-end justify-between gap-2 border-b border-border/60 pb-2">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bảng điều khiển</p>
            <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
              <LayoutDashboard className="h-5 w-5 text-primary" aria-hidden />
              Theo quyền được cấp
            </h1>
          </div>
        </header>

        <ScrollableHorizontalStrip
          role="tablist"
          aria-label="Mục bảng điều khiển"
          className="border-b border-border bg-background pb-px"
          innerClassName="flex flex-nowrap gap-0.5"
        >
          {visibleTabs.map((tab) => {
            if (tab.nestedUnder === "lttp") {
              const isLttpActive = pathname === "/dashboard/lttp" || pathname.startsWith("/dashboard/lttp/");
              return (
                <DashboardLttpTabMenu
                  key={tab.path}
                  items={lttpSubtabs}
                  isActive={isLttpActive}
                  tabClassName={tabClassName}
                />
              );
            }
            return (
              <GuardedNavLink
                key={tab.path}
                routeAccessKey={tab.routeAccessKey}
                href={`/dashboard/${tab.path}`}
                end
                role="tab"
                className={tabClassName}
              >
                {tab.label}
              </GuardedNavLink>
            );
          })}
        </ScrollableHorizontalStrip>
      </div>

      <div role="tabpanel" className="min-w-0">
        {children}
      </div>
    </div>
  );
}
