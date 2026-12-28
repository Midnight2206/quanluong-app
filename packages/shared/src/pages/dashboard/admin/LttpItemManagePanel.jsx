"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StickyResponsiveTable } from "@/components/common/StickyHorizontalTable";
import {
  useGetLttpFoodGroupsQuery,
  useGetLttpItemManageQuery,
  useGetLttpSuppliersQuery,
  usePatchLttpCommodityMutation,
  usePatchLttpItemPriceMutation,
  usePutLttpCommodityDefaultSupplierMutation,
} from "@/features/lttp/api/lttpApi";
import { notifyError, notifySuccess } from "@/services/notify";
import { formatVnd } from "@/utils/formatVnd";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";
import { cn } from "@/utils/cn";
import { canSeeLttpPartnerPrice } from "./lttpNewtableFilters";
import { resolveLttpItemBack } from "../lttpItemBack";

const OTHER_CODE = "other";

function localYmd() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function LttpItemManagePanel({
  unitId,
  canWrite,
  canWriteCommodity = false,
  canReadPrices = true,
  commodityId = null,
  user = null,
}) {
  const router = useRouter();
  const selectedId = commodityId ? Number(commodityId) : null;
  const canPartner = canSeeLttpPartnerPrice(user);
  const [date] = useState(localYmd);
  const { data: groupsData } = useGetLttpFoodGroupsQuery();
  const groups = groupsData ?? [];
  const { data: suppliersData } = useGetLttpSuppliersQuery(unitId, { skip: !unitId });
  const suppliers = suppliersData ?? [];

  const detailQuery = useGetLttpItemManageQuery(selectedId, date, { skip: !selectedId });
  const detail = detailQuery.data;
  const [patchPrice] = usePatchLttpItemPriceMutation();
  const [patchCommodity] = usePatchLttpCommodityMutation();
  const [putDefaultSupplier] = usePutLttpCommodityDefaultSupplierMutation();

  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [groupId, setGroupId] = useState("");
  const [measureUnit, setMeasureUnit] = useState("");
  const [conversionRate, setConversionRate] = useState("");
  const [unitPrice, setUnitPrice] = useState("");
  const [tgsxPrice, setTgsxPrice] = useState("");
  const [partnerUnitPrice, setPartnerUnitPrice] = useState("");
  const [defaultSupplierId, setDefaultSupplierId] = useState("");
  const [effectiveDate, setEffectiveDate] = useState(localYmd);

  useEffect(() => {
    if (!detail?.commodity) return;
    setName(detail.commodity.name ?? "");
    setCode(detail.commodity.code ?? "");
    setGroupId(detail.commodity.groupId != null ? String(detail.commodity.groupId) : "");
    setMeasureUnit(detail.commodity.measureUnit ?? "");
    setConversionRate(
      detail.commodity.conversionRate != null ? String(detail.commodity.conversionRate) : "",
    );
    setUnitPrice(detail.current?.unitPrice ?? "");
    setTgsxPrice(detail.current?.tgsxPrice ?? "");
    setPartnerUnitPrice(canPartner ? (detail.current?.partnerUnitPrice ?? "") : "");
    setDefaultSupplierId(
      detail.commodity.defaultSupplierId != null ? String(detail.commodity.defaultSupplierId) : "",
    );
  }, [detail, canPartner]);

  const selectedGroup = groups.find((group) => String(group.id) === String(groupId));
  const groupIsOther = !groupId || selectedGroup?.code === OTHER_CODE;
  const history = detail?.history ?? [];

  async function saveAttributes(event) {
    event.preventDefault();
    if (!selectedId) return;
    if (!groupIsOther && (conversionRate === "" || Number(conversionRate) <= 0)) {
      notifyError("Nhóm này cần tỷ lệ quy đổi (số dương).");
      return;
    }
    try {
      await patchCommodity({
        id: selectedId,
        body: {
          name: name.trim(),
          code: code.trim(),
          measureUnit: measureUnit.trim(),
          groupId: groupId === "" ? null : Number(groupId),
          conversionRate: groupIsOther ? null : conversionRate === "" ? null : Number(conversionRate),
        },
      }).unwrap();
      const previousSupplier =
        detail.commodity.defaultSupplierId != null ? String(detail.commodity.defaultSupplierId) : "";
      if (defaultSupplierId !== previousSupplier) {
        await putDefaultSupplier({
          id: selectedId,
          lttpSupplierId: defaultSupplierId === "" ? null : Number(defaultSupplierId),
        }).unwrap();
      }
      notifySuccess("Đã lưu mặt hàng.");
      detailQuery.refetch();
    } catch (err) {
      notifyError(err?.data?.message || "Không lưu được mặt hàng.");
    }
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

  function goBack() {
    const decision = resolveLttpItemBack({
      historyLength: window.history.length,
      referrer: document.referrer,
      currentOrigin: window.location.origin,
    });
    if (decision.action === "back") {
      router.back();
      return;
    }
    router.push(decision.href);
  }

  const backButton = (
    <Button
      type="button"
      variant="ghost"
      className="h-9 gap-1 px-2 text-xs max-lg:min-h-11"
      onClick={goBack}
    >
      <ChevronLeft className="size-3.5" aria-hidden />
      Quay lại
    </Button>
  );

  if (!selectedId) {
    return (
      <div className="space-y-3">
        {backButton}
        <p className="text-xs text-muted-foreground">Không có mặt hàng.</p>
      </div>
    );
  }
  if (detailQuery.isLoading) {
    return (
      <div className="space-y-3">
        {backButton}
        <p className="text-xs text-muted-foreground">Đang tải…</p>
      </div>
    );
  }
  if (detailQuery.isError || !detail?.commodity) {
    return (
      <div className="space-y-3">
        {backButton}
        <p className="text-xs text-destructive">
          {detailQuery.error?.data?.message || "Không tải được mặt hàng."}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {backButton}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {detail.commodity.code} · {detail.commodity.name}
        </p>
        <Link href="/dashboard/lttp/commodities" className="text-xs text-primary underline-offset-2 hover:underline">
          Mặt hàng
        </Link>
      </div>

      <form
        data-local-commit-form="true"
        onSubmit={saveAttributes}
        className="grid gap-2 rounded-lg border border-border/70 p-3 sm:grid-cols-2"
        aria-labelledby="lttp-item-attrs-title"
      >
        <p id="lttp-item-attrs-title" className="text-xs font-medium sm:col-span-2">
          Thuộc tính
        </p>
        <label className="text-xs" htmlFor="lttp-item-name">
          Tên
          <input
            id="lttp-item-name"
            className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={!canWriteCommodity}
            required
          />
        </label>
        <label className="text-xs" htmlFor="lttp-item-code">
          Mã
          <input
            id="lttp-item-code"
            className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            disabled={!canWriteCommodity}
            required
          />
        </label>
        <label className="text-xs" htmlFor="lttp-item-group">
          Nhóm
          <select
            id="lttp-item-group"
            className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            disabled={!canWriteCommodity}
          >
            <option value="">Khác (mặc định)</option>
            {groups.map((group) => (
              <option key={group.id} value={String(group.id)}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs" htmlFor="lttp-item-uom">
          Đơn vị tính
          <input
            id="lttp-item-uom"
            className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
            value={measureUnit}
            onChange={(e) => setMeasureUnit(e.target.value)}
            disabled={!canWriteCommodity}
            required
          />
        </label>
        <label className="text-xs" htmlFor="lttp-item-conv">
          Tỷ lệ quy đổi
          <input
            id="lttp-item-conv"
            className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base", groupIsOther && "opacity-50")}
            value={conversionRate}
            onChange={(e) => setConversionRate(e.target.value)}
            disabled={!canWriteCommodity || groupIsOther}
          />
        </label>
        <label className="text-xs" htmlFor="lttp-item-supplier">
          Nhà cung cấp mặc định
          <select
            id="lttp-item-supplier"
            className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
            value={defaultSupplierId}
            onChange={(e) => setDefaultSupplierId(e.target.value)}
            disabled={!canWriteCommodity && !canWrite}
          >
            <option value="">—</option>
            {suppliers.map((supplier) => (
              <option key={supplier.id} value={String(supplier.id)}>
                {supplier.name}
              </option>
            ))}
          </select>
        </label>
        {canWriteCommodity ? (
          <div className="sm:col-span-2">
            <Button type="submit" className="h-9 text-xs max-lg:min-h-11">
              Lưu thuộc tính
            </Button>
          </div>
        ) : null}
      </form>

      {canReadPrices ? (
      <div className="space-y-2 rounded-lg border border-border/70 p-3">
        <p className="text-xs font-medium">Giá</p>
        {canWrite ? (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs" htmlFor="lttp-item-price-date">
              Ngày áp dụng
              <input
                id="lttp-item-price-date"
                type="date"
                className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
                value={effectiveDate}
                onChange={(e) => setEffectiveDate(e.target.value)}
              />
            </label>
            <label className="text-xs" htmlFor="lttp-item-market-price">
              Giá thị trường
              <input
                id="lttp-item-market-price"
                type="number"
                inputMode="decimal"
                className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
              />
            </label>
            <label className="text-xs" htmlFor="lttp-item-tgsx-price">
              Giá TGSX
              <input
                id="lttp-item-tgsx-price"
                type="number"
                inputMode="decimal"
                className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
                value={tgsxPrice}
                onChange={(e) => setTgsxPrice(e.target.value)}
              />
            </label>
            {canPartner ? (
              <label className="text-xs" htmlFor="lttp-item-partner-price">
                Giá đối tác
                <input
                  id="lttp-item-partner-price"
                  type="number"
                  inputMode="decimal"
                  className={cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base")}
                  value={partnerUnitPrice}
                  onChange={(e) => setPartnerUnitPrice(e.target.value)}
                />
              </label>
            ) : null}
            <Button type="button" className="h-9 text-xs max-lg:min-h-11" onClick={() => savePrice(false)}>
              Lưu giá
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-3 text-xs">
            <span>Giá thị trường: {detail.current?.unitPrice != null ? formatVnd(detail.current.unitPrice) : "—"}</span>
            <span>Giá TGSX: {detail.current?.tgsxPrice != null ? formatVnd(detail.current.tgsxPrice) : "—"}</span>
            {canPartner ? (
              <span>
                Giá đối tác:{" "}
                {detail.current?.partnerUnitPrice != null ? formatVnd(detail.current.partnerUnitPrice) : "—"}
              </span>
            ) : null}
          </div>
        )}
      </div>
      ) : null}

      {canReadPrices ? (
      <div className="space-y-2">
        <p className="text-xs font-medium">Lịch sử đổi giá</p>
        <StickyResponsiveTable stickyLevel={1} className="border-border/60">
          <table className="w-full min-w-[36rem] border-collapse text-left text-xs">
            <caption className="sr-only">Lịch sử đổi giá mặt hàng</caption>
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
              {history.length ? (
                history.map((row) => (
                  <tr key={row.id} className="border-b border-border/50">
                    <td className="px-2 py-1">{row.effectiveDate}</td>
                    <td className="px-2 py-1">{row.changedBy || "—"}</td>
                    <td className="px-2 py-1">{String(row.createdAt).slice(0, 19).replace("T", " ")}</td>
                    <td className="px-2 py-1 text-right tabular-nums">{formatVnd(row.unitPrice)}</td>
                    <td className="px-2 py-1 text-right tabular-nums">
                      {row.tgsxPrice != null ? formatVnd(row.tgsxPrice) : "—"}
                    </td>
                    {canPartner ? (
                      <td className="px-2 py-1 text-right tabular-nums">
                        {row.partnerUnitPrice != null ? formatVnd(row.partnerUnitPrice) : "—"}
                      </td>
                    ) : null}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={canPartner ? 6 : 5} className="px-2 py-4 text-center text-muted-foreground">
                    Chưa có lịch sử đổi giá.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </StickyResponsiveTable>
      </div>
      ) : null}
    </div>
  );
}
