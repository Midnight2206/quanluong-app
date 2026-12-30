"use client";

import { Loader2 } from "lucide-react";
import { StickyResponsiveTable } from "@/components/common/StickyHorizontalTable";
import { cn } from "@/utils/cn";
import { formatVnd } from "@/utils/formatVnd";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";
import { LttpCommodityNameLink } from "./LttpCommodityNameLink";
import { canSeeLttpPartnerPrice } from "./lttpNewtableFilters";
import { buildNewtableViewRows, newtableViewPriceColumns } from "./lttpNewtableViewHelpers";

export function LttpNewtableView({
  user = null,
  foodGroups = [],
  suppliers = [],
  commodities = [],
  filterGroup = "",
  filterSupplier = "",
  filterName = "",
  filterCode = "",
  appliedFilters = {},
  onFilterChange,
  viewDate,
  onViewDateChange,
  items = [],
  loading = false,
}) {
  const canPartner = canSeeLttpPartnerPrice(user);
  const priceColumns = newtableViewPriceColumns(canPartner);
  const rows = buildNewtableViewRows({
    commodities,
    items,
    filters: appliedFilters,
    canPartner,
  });
  const colSpan = 6 + priceColumns.length;

  return (
    <div className="space-y-3">
      <search aria-label="Lọc bảng giá LTTP" className="flex flex-wrap items-end gap-2">
        <div className="contents" data-ui-preference="true">
          <label className="text-xs" htmlFor="lttp-newtable-group">
            Nhóm
            <select
              id="lttp-newtable-group"
              className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
              value={filterGroup}
              onChange={(e) => onFilterChange("groupId", e.target.value)}
            >
              <option value="">Tất cả</option>
              {foodGroups.map((g) => (
                <option key={g.id} value={String(g.id)}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs" htmlFor="lttp-newtable-supplier">
            Đối tác mặc định
            <select
              id="lttp-newtable-supplier"
              className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
              value={filterSupplier}
              onChange={(e) => onFilterChange("supplierId", e.target.value)}
            >
              <option value="">Tất cả</option>
              {suppliers.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs" htmlFor="lttp-newtable-name">
            Tên
            <input
              id="lttp-newtable-name"
              className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
              value={filterName}
              autoComplete="off"
              onChange={(e) => onFilterChange("name", e.target.value)}
            />
          </label>
          <label className="text-xs" htmlFor="lttp-newtable-code">
            Mã
            <input
              id="lttp-newtable-code"
              className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
              value={filterCode}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => onFilterChange("code", e.target.value)}
            />
          </label>
          <label className="text-xs" htmlFor="lttp-newtable-view-date">
            Ngày
            <input
              id="lttp-newtable-view-date"
              type="date"
              className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
              value={viewDate}
              onChange={(e) => onViewDateChange(e.target.value)}
            />
          </label>
        </div>
        {loading ? (
          <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden />
        ) : null}
      </search>
      <StickyResponsiveTable stickyLevel={1} className="border-border/60">
        <table className="w-full min-w-[64rem] border-collapse text-left text-[11px]">
          <caption className="sr-only">Bảng giá LTTP theo ngày</caption>
          <thead className="bg-secondary/90">
            <tr className="border-b border-border text-[10px] uppercase text-muted-foreground">
              <th className="px-2 py-1.5">Mã</th>
              <th className="px-2 py-1.5">Tên</th>
              <th className="px-2 py-1.5">Đơn vị tính</th>
              <th className="px-2 py-1.5">Nhóm</th>
              <th className="px-2 py-1.5">Đối tác mặc định</th>
              <th className="px-2 py-1.5">Tỷ lệ quy đổi</th>
              {priceColumns.map((col) => (
                <th key={col.key} className="px-2 py-1.5 text-right">
                  {col.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((row) => (
                <tr key={row.commodityId} className="border-b border-border/50">
                  <td className="px-2 py-1 font-mono text-[10px]">{row.code}</td>
                  <td className="px-2 py-1">
                    <LttpCommodityNameLink id={row.commodityId} name={row.name} />
                  </td>
                  <td className="px-2 py-1">{row.measureUnit || "—"}</td>
                  <td className="px-2 py-1">{row.groupName || "—"}</td>
                  <td className="px-2 py-1">{row.defaultSupplierName || "—"}</td>
                  <td className="whitespace-nowrap px-2 py-1 tabular-nums">
                    {row.conversionRate ?? "—"}
                  </td>
                  {priceColumns.map((col) => (
                    <td
                      key={col.key}
                      className="whitespace-nowrap px-2 py-1 text-right tabular-nums"
                    >
                      {row[col.key] == null ? "—" : formatVnd(row[col.key])}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={colSpan}
                  className="px-3 py-8 text-center text-[11px] text-muted-foreground"
                >
                  {loading ? "Đang tải…" : "Không có mặt hàng hoặc chưa có giá cho ngày đã chọn."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </StickyResponsiveTable>
    </div>
  );
}
