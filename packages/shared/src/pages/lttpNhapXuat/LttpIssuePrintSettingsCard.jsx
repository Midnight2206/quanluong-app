"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useCurrentUser } from "@/features/auth/model/authSlice";
import {
  useGetLttpIssueFormDefaultsQuery,
  usePutLttpIssueFormDefaultsMutation,
} from "@/features/lttp/api/lttpApi";
import { notifyError, notifySuccess } from "@/services/notify";
import { cn } from "@/utils/cn";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";

export function LttpIssuePrintSettingsCard({ unitId, canWrite }) {
  const user = useCurrentUser();
  const profileDonViCapTren = String(user?.profile?.donViCapTren ?? "").trim();
  const profileDonVi = String(user?.profile?.donVi ?? "").trim();
  const { data: formDefPayload } = useGetLttpIssueFormDefaultsQuery(unitId, {
    skip: unitId == null,
  });
  const [putFormDefaults, { isLoading: putDefBusy }] =
    usePutLttpIssueFormDefaultsMutation();
  const [printHeaderLine1, setPrintHeaderLine1] = useState("");
  const [printHeaderLine2, setPrintHeaderLine2] = useState("Quân nhu");
  const [formMauSo, setFormMauSo] = useState("Mẫu SS14-QN10");
  const [warehouseFrom, setWarehouseFrom] = useState("Quân nhu");
  const [signerApprover, setSignerApprover] = useState("");

  useEffect(() => {
    if (formDefPayload?.unitId !== unitId) {
      return;
    }
    const d = formDefPayload.defaults;
    if (!d) {
      return;
    }
    if (d.printLine1 != null) {
      setPrintHeaderLine1(d.printLine1);
    }
    if (d.printLine2 != null) {
      setPrintHeaderLine2(d.printLine2);
    }
    if (d.formMauSo != null) {
      setFormMauSo(d.formMauSo);
    }
    if (d.warehouseFrom != null) {
      setWarehouseFrom(d.warehouseFrom);
    }
    if (d.signerApprover != null) {
      setSignerApprover(d.signerApprover);
    }
  }, [formDefPayload, unitId]);

  async function saveDefaults(e) {
    e.preventDefault();
    if (!unitId || !canWrite) {
      return;
    }
    try {
      await putFormDefaults({
        unitId,
        printLine1: printHeaderLine1,
        printLine2: printHeaderLine2,
        formMauSo,
        warehouseFrom,
        signerApprover,
      });
      notifySuccess("Đã lưu cấu hình mẫu in theo đơn vị.");
    } catch (err) {
      notifyError(
        err?.data?.message || err?.message || "Lưu mẫu in không thành công.",
      );
    }
  }

  return (
    <form
      data-local-commit-form="true"
      onSubmit={saveDefaults}
      className="space-y-2 rounded-lg border border-border/70 bg-card p-3"
      aria-labelledby="lttp-print-settings-title"
    >
      <p id="lttp-print-settings-title" className="text-xs font-medium text-foreground">
        Cài đặt mẫu in
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <label className="text-[10px] text-muted-foreground" htmlFor="lttp-print-line-1">
          Dòng 1
          <input
            id="lttp-print-line-1"
            name="printLine1"
            className={cn(inputClass, "mt-0.5 max-lg:min-h-11 max-lg:text-base")}
            value={printHeaderLine1}
            onChange={(e) => setPrintHeaderLine1(e.target.value)}
            placeholder={profileDonViCapTren || "VD: TRUNG ĐOÀN …"}
            disabled={!canWrite}
          />
        </label>
        <label className="text-[10px] text-muted-foreground" htmlFor="lttp-print-line-2">
          Dòng 2
          <input
            id="lttp-print-line-2"
            name="printLine2"
            className={cn(inputClass, "mt-0.5 max-lg:min-h-11 max-lg:text-base")}
            value={printHeaderLine2}
            onChange={(e) => setPrintHeaderLine2(e.target.value)}
            placeholder={profileDonVi || "VD: QUÂN NHU"}
            disabled={!canWrite}
          />
        </label>
        <label className="text-[10px] text-muted-foreground" htmlFor="lttp-print-mau-so">
          Mẫu số
          <input
            id="lttp-print-mau-so"
            name="formMauSo"
            className={cn(inputClass, "mt-0.5 max-lg:min-h-11 max-lg:text-base")}
            value={formMauSo}
            onChange={(e) => setFormMauSo(e.target.value)}
            disabled={!canWrite}
          />
        </label>
        <label className="text-[10px] text-muted-foreground" htmlFor="lttp-print-warehouse">
          Nhận tại kho
          <input
            id="lttp-print-warehouse"
            name="warehouseFrom"
            className={cn(inputClass, "mt-0.5 max-lg:min-h-11 max-lg:text-base")}
            value={warehouseFrom}
            onChange={(e) => setWarehouseFrom(e.target.value)}
            disabled={!canWrite}
          />
        </label>
        <label className="text-[10px] text-muted-foreground sm:col-span-2" htmlFor="lttp-print-approver">
          Người duyệt mặc định
          <input
            id="lttp-print-approver"
            name="signerApprover"
            className={cn(inputClass, "mt-0.5 max-lg:min-h-11 max-lg:text-base")}
            value={signerApprover}
            onChange={(e) => setSignerApprover(e.target.value)}
            disabled={!canWrite}
          />
        </label>
      </div>
      <Button
        type="submit"
        size="sm"
        variant="secondary"
        className="h-8 text-xs"
        disabled={!canWrite || unitId == null || putDefBusy}
      >
        {putDefBusy ? <Loader2 className="size-3.5 animate-spin" /> : null}
        Lưu cấu hình mẫu in
      </Button>
    </form>
  );
}
