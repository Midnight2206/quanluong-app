"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { StickyResponsiveTable } from "@/components/common/StickyHorizontalTable";
import {
  useGetLttpFoodGroupsQuery,
  useGetLttpItemManageQuery,
  useGetLttpPriceBoardQuery,
  useGetLttpSuppliersQuery,
  usePatchLttpItemPriceMutation,
} from "@/features/lttp/api/lttpApi";
import { notifyError, notifySuccess } from "@/services/notify";
import { formatVnd } from "@/utils/formatVnd";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";
import { cn } from "@/utils/cn";
import { canSeeLttpPartnerPrice } from "./lttpNewtableFilters";

function localYmd() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function LttpItemManagePanel({
  unitId,
  canWrite,
  commodityId = null,
  detailOnly = false,
  user = null,
}) {
  const searchParams = useSearchParams();
  const presetId = commodityId || searchParams?.get("commodityId");
  const canPartner = canSeeLttpPartnerPrice(user);
  const [date, setDate] = useState(localYmd);
  const [groupId, setGroupId] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState(null);
  const [selectedId, setSelectedId] = useState(presetId ? Number(presetId) : null);
  const [historyOpen, setHistoryOpen] = useState(Boolean(presetId) || detailOnly);

  const { data: groupsData } = useGetLttpFoodGroupsQuery();
  const groups = groupsData ?? [];
  const { data: suppliersData } = useGetLttpSuppliersQuery(unitId, { skip: !unitId });
  const suppliers = suppliersData ?? [];

  useEffect(() => {
    if (presetId) {
      setSelectedId(Number(presetId));
      setHistoryOpen(true);
    }
  }, [presetId]);

  const boardQuery = useGetLttpPriceBoardQuery(
    { unitId, date, ...(applied || {}) },
    { skip: !unitId || !applied || detailOnly },
  );
  const items = boardQuery.data?.items ?? [];

  const detailQuery = useGetLttpItemManageQuery(selectedId, date, { skip: !selectedId });
  const detail = detailQuery.data;
  const [patchPrice] = usePatchLttpItemPriceMutation();
  const [unitPrice, setUnitPrice] = useState("");
  const [tgsxPrice, setTgsxPrice] = useState("");
  const [partnerUnitPrice, setPartnerUnitPrice] = useState("");
  const [defaultSupplierId, setDefaultSupplierId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localYmd);

  useEffect(() => {
    if (!detail?.commodity) return;
    setUnitPrice(detail.current?.unitPrice ?? "");
    setTgsxPrice(detail.current?.tgsxPrice ?? "");
    setPartnerUnitPrice(canPartner ? (detail.current?.partnerUnitPrice ?? "") : "");
    setDefaultSupplierId(detail.commodity.defaultSupplierId != null ? String(detail.commodity.defaultSupplierId) : "");
  }, [detail, canPartner]);

  const history = detail?.history ?? [];

  function applyFilters(event) {
    event.preventDefault();
    if (!groupId && !supplierId && !name.trim() && !code.trim()) {
      setApplied(null);
      return;
    }
    setApplied({
      groupId: groupId || undefined,
      supplierId: supplierId || undefined,
      name: name.trim() || undefined,
      code: code.trim() || undefined,
    });
  }

  async function savePrice(confirmOverwrite = false) {
    if (!selectedId || !effectiveDate) {
      notifyError("Chọn ngày áp dụng.");
      return;
    }
    try {
      const body = {
        unitPrice: Number(unitPrice),
        tgsxPrice: tgsxPrice === "" ? null : Number(tgsxPrice),
        defaultSupplierId: defaultSupplierId === "" ? null : Number(defaultSupplierId),
        effectiveDate,
        confirmOverwrite,
      };
      if (canPartner) {
        body.partnerUnitPrice = partnerUnitPrice === "" ? null : Number(partnerUnitPrice);
      }
      await patchPrice({
        id: selectedId,
        body,
      }).unwrap();
      notifySuccess("Đã lưu giá.");
    } catch (err) {
      const conflicts = err?.data?.error?.details?.conflicts || err?.data?.details?.conflicts;
      if (err?.status === 409 && conflicts?.length) {
        const ok = window.confirm(
          `Đã có giá ngày ${effectiveDate} cho ${conflicts.map((row) => row.code).join(", ")}. Ghi đè?`,
        );
        if (ok) await savePrice(true);
        return;
      }
      notifyError(err?.data?.message || "Không lưu được giá.");
    }
  }

  const selectedLabel = useMemo(() => {
    if (!detail?.commodity) return "";
    return `${detail.commodity.code} · ${detail.commodity.name}`;
  }, [detail]);

  return (
    <div className="space-y-3">
      {detailOnly ? null : (
        <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-2">
          <label className="text-xs">
            Ngày giá
            <input type="date" className={cn(inputClass, "mt-0.5 block")} value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label className="text-xs">
            Nhóm
            <select className={cn(inputClass, "mt-0.5 block")} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">Tất cả</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>{group.name}</option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            Đối tác mặc định
            <select className={cn(inputClass, "mt-0.5 block")} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">Tất cả</option>
              {suppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
              ))}
            </select>
          </label>
          <label className="min-w-[8rem] flex-1 text-xs">
            Tên
            <input className={cn(inputClass, "mt-0.5 block")} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="min-w-[6rem] text-xs">
            Mã
            <input className={cn(inputClass, "mt-0.5 block")} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
          <Button type="submit" className="h-9 text-xs max-lg:min-h-11">Lọc</Button>
        </form>
      )}

      {!detailOnly && applied ? (
        <StickyResponsiveTable stickyLevel={1} className="border-border/60">
          <table className="w-full min-w-[40rem] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[10px] uppercase text-muted-foreground">
                <th className="px-2 py-1.5">Mã</th>
                <th className="px-2 py-1.5">Tên</th>
                <th className="px-2 py-1.5">Nhóm</th>
                <th className="px-2 py-1.5 text-right">Giá hiệu lực</th>
                <th className="px-2 py-1.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {items.map((row) => (
                <tr key={row.id} className="border-b border-border/50">
                  <td className="px-2 py-1 font-mono text-[10px]">{row.code}</td>
                  <td className="px-2 py-1">{row.name}</td>
                  <td className="px-2 py-1 text-muted-foreground">{row.groupName}</td>
                  <td className="px-2 py-1 text-right tabular-nums">
                    {row.unitPrice != null ? formatVnd(row.unitPrice) : "—"}
                  </td>
                  <td className="px-2 py-1 text-right">
                    <Button
                      type="button"
                      variant="secondary"
                      className="h-8 text-xs max-lg:min-h-11"
                      onClick={() => {
                        setSelectedId(row.id);
                        setHistoryOpen(true);
                      }}
                    >
                      Chi tiết
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </StickyResponsiveTable>
      ) : null}

      {selectedId && detail?.commodity ? (
        <div className="space-y-2 rounded-lg border border-border/70 p-3">
          <p className="text-sm font-medium">{selectedLabel}</p>
          <p className="text-xs text-muted-foreground">
            {detail.commodity.measureUnit}
            {detail.commodity.groupName ? ` · ${detail.commodity.groupName}` : ""}
            {detail.commodity.conversionRate != null ? ` · QĐ ${detail.commodity.conversionRate}` : ""}
          </p>
          {canWrite ? (
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs">
                Ngày áp dụng
                <input type="date" className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")} value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
              </label>
              <label className="text-xs">
                Giá thị trường
                <input type="number" inputMode="decimal" className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
              </label>
              <label className="text-xs">
                Giá TGSX
                <input type="number" inputMode="decimal" className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")} value={tgsxPrice} onChange={(e) => setTgsxPrice(e.target.value)} />
              </label>
              {canPartner ? (
                <label className="text-xs">
                  Giá đối tác
                  <input type="number" inputMode="decimal" className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")} value={partnerUnitPrice} onChange={(e) => setPartnerUnitPrice(e.target.value)} />
                </label>
              ) : null}
              <label className="text-xs">
                Đối tác mặc định
                <select className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")} value={defaultSupplierId} onChange={(e) => setDefaultSupplierId(e.target.value)}>
                  <option value="">—</option>
                  {suppliers.map((supplier) => (
                    <option key={supplier.id} value={String(supplier.id)}>{supplier.name}</option>
                  ))}
                </select>
              </label>
              <Button type="button" className="h-9 text-xs max-lg:min-h-11" onClick={() => savePrice(false)}>Lưu</Button>
            </div>
          ) : (
            <div className="flex flex-wrap gap-3 text-xs">
              <span>Giá thị trường: {detail.current?.unitPrice != null ? formatVnd(detail.current.unitPrice) : "—"}</span>
              <span>Giá TGSX: {detail.current?.tgsxPrice != null ? formatVnd(detail.current.tgsxPrice) : "—"}</span>
              {canPartner ? (
                <span>Giá đối tác: {detail.current?.partnerUnitPrice != null ? formatVnd(detail.current.partnerUnitPrice) : "—"}</span>
              ) : null}
            </div>
          )}
          <Button type="button" variant="ghost" className="h-8 text-xs" onClick={() => setHistoryOpen((open) => !open)}>
            Lịch sử đổi giá
          </Button>
          {historyOpen ? (
            <StickyResponsiveTable stickyLevel={1} className="border-border/60">
              <table className="w-full min-w-[36rem] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[10px] uppercase text-muted-foreground">
                    <th className="px-2 py-1.5">Ngày áp dụng</th>
                    <th className="px-2 py-1.5">Người đổi</th>
                    <th className="px-2 py-1.5">Lúc</th>
                    <th className="px-2 py-1.5 text-right">Giá thị trường</th>
                    <th className="px-2 py-1.5 text-right">Giá TGSX</th>
                    {canPartner ? <th className="px-2 py-1.5 text-right">Giá đối tác</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {history.map((row) => (
                    <tr key={row.id} className="border-b border-border/50">
                      <td className="px-2 py-1">{row.effectiveDate}</td>
                      <td className="px-2 py-1">{row.changedBy || "—"}</td>
                      <td className="px-2 py-1">{String(row.createdAt).slice(0, 19).replace("T", " ")}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{formatVnd(row.unitPrice)}</td>
                      <td className="px-2 py-1 text-right tabular-nums">{row.tgsxPrice != null ? formatVnd(row.tgsxPrice) : "—"}</td>
                      {canPartner ? (
                        <td className="px-2 py-1 text-right tabular-nums">{row.partnerUnitPrice != null ? formatVnd(row.partnerUnitPrice) : "—"}</td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </StickyResponsiveTable>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
