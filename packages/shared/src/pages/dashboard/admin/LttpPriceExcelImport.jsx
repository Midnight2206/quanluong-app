"use client";

import { useId, useRef, useState } from "react";
import { Download, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { StickyResponsiveTable } from "@/components/common/StickyHorizontalTable";
import {
  useImportLttpPriceTableMutation,
  usePreviewLttpPriceTableMutation,
} from "@/features/lttp/api/lttpApi";
import { useConfirm } from "@/contexts/ConfirmProvider";
import httpClient from "@/services/httpClient";
import { notifyError, notifySuccess } from "@/services/notify";
import { cn } from "@/utils/cn";
import { formatVnd } from "@/utils/formatVnd";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";
import {
  LTTP_EXCEL_ACCEPT,
  describeLttpExcelFileChoice,
  formatLttpExcelFileSize,
  lttpExcelImportStatusLabel,
} from "./lttpPriceExcelImportHelpers";

const fieldClass = cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base");

function localYmd(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function LttpPriceExcelImport({ selectedUnitId }) {
  const { confirm } = useConfirm();
  const fileInputId = useId();
  const dateInputId = useId();
  const noteInputId = useId();
  const dialogRef = useRef(null);
  const [previewImport] = usePreviewLttpPriceTableMutation();
  const [confirmImport] = useImportLttpPriceTableMutation();
  const [impDate, setImpDate] = useState(() => localYmd());
  const [impNote, setImpNote] = useState("");
  const [impFile, setImpFile] = useState(null);
  const [status, setStatus] = useState("");
  const [fileError, setFileError] = useState("");
  const [preview, setPreview] = useState(null);
  const [tplLoading, setTplLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  async function downloadImportTemplate() {
    if (!selectedUnitId) {
      notifyError("Chọn đơn vị.");
      return;
    }
    setTplLoading(true);
    try {
      const res = await httpClient.get("/lttp/price-tables/import-template", {
        params: { unitId: selectedUnitId, date: impDate },
        responseType: "blob",
      });
      const blob = new Blob([res.data], {
        type:
          res.headers["content-type"] ||
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `lttp-mau-banggia-u${selectedUnitId}-${impDate}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
      notifySuccess("Đã tải file mẫu.");
    } catch (err) {
      notifyError(err?.response?.data?.message || err?.message || "Không tải được mẫu.");
    } finally {
      setTplLoading(false);
    }
  }

  async function runPreview(file, date) {
    setStatus("sending");
    setPreview(null);
    setFileError("");
    try {
      setStatus("reading");
      const data = await previewImport({
        file,
        unitId: selectedUnitId,
        effectiveDate: date,
      }).unwrap();
      setPreview(data);
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setFileError(err?.data?.message || "Không đọc được file.");
    }
  }

  async function onFileChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    setPreview(null);
    setFileError("");
    if (!file) {
      setImpFile(null);
      setStatus("");
      return;
    }
    const choice = describeLttpExcelFileChoice(file);
    if (!choice.ok) {
      setImpFile(null);
      setStatus("error");
      setFileError(choice.message);
      return;
    }
    if (!impDate) {
      setImpFile(file);
      setStatus("error");
      setFileError("Chọn ngày áp dụng trước khi đọc file.");
      return;
    }
    if (!selectedUnitId) {
      setStatus("error");
      setFileError("Chọn đơn vị.");
      return;
    }
    setImpFile(file);
    await runPreview(file, impDate);
  }

  function clearFile() {
    setImpFile(null);
    setPreview(null);
    setStatus("");
    setFileError("");
  }

  async function onDateChange(next) {
    setImpDate(next);
    if (impFile && next) {
      await runPreview(impFile, next);
    }
  }

  async function onConfirmSave() {
    if (!impFile || !preview || status !== "done" || !preview.validCount) return;
    if (preview.problemCount) {
      notifyError("Còn dòng lỗi — sửa file rồi đọc lại.");
      return;
    }
    let overwrite = false;
    if (preview.needsConfirmOverwrite) {
      const ok = await confirm({
        title: "Ghi đè giá",
        message: `Ngày ${impDate} đã có giá. Ghi đè?`,
        confirmLabel: "Ghi đè",
        variant: "danger",
      });
      if (!ok) return;
      overwrite = true;
    }
    setSaving(true);
    try {
      const result = await confirmImport({
        file: impFile,
        unitId: selectedUnitId,
        effectiveDate: impDate,
        note: impNote.trim() || null,
        confirmOverwrite: overwrite,
      }).unwrap();
      notifySuccess(`Đã lưu. ${result?.changedCount ?? 0} mặt hàng đổi giá.`);
      clearFile();
    } catch (err) {
      const conflicts = err?.data?.error?.details?.conflicts || err?.data?.details?.conflicts;
      if (err?.status === 409 && conflicts?.length) {
        const ok = await confirm({
          title: "Ghi đè giá",
          message: `Ngày ${impDate} đã có giá. Ghi đè?`,
          confirmLabel: "Ghi đè",
          variant: "danger",
        });
        if (!ok) return;
        try {
          const result = await confirmImport({
            file: impFile,
            unitId: selectedUnitId,
            effectiveDate: impDate,
            note: impNote.trim() || null,
            confirmOverwrite: true,
          }).unwrap();
          notifySuccess(`Đã lưu. ${result?.changedCount ?? 0} mặt hàng đổi giá.`);
          clearFile();
        } catch (retryErr) {
          notifyError(retryErr?.data?.message || "Không lưu được.");
        }
        return;
      }
      notifyError(err?.data?.message || "Không lưu được.");
    } finally {
      setSaving(false);
    }
  }

  const canConfirm =
    status === "done" && preview && preview.validCount > 0 && preview.problemCount === 0 && !saving;

  return (
    <>
      <form
        data-local-commit-form="true"
        className="max-w-3xl space-y-3 text-xs"
        aria-labelledby="lttp-excel-import-title"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirmSave();
        }}
      >
        <p id="lttp-excel-import-title" className="sr-only">
          Nhập Excel bảng giá
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[10rem] flex-1 space-y-0.5" htmlFor={dateInputId}>
            Ngày áp dụng
            <input
              id={dateInputId}
              name="effectiveDate"
              type="date"
              required
              className={fieldClass}
              value={impDate}
              onChange={(e) => onDateChange(e.target.value)}
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            className="h-9 gap-1.5 text-xs max-lg:min-h-11"
            disabled={tplLoading || !selectedUnitId || !impDate}
            onClick={() => downloadImportTemplate()}
          >
            {tplLoading ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Download className="size-3.5" aria-hidden />}
            Tải mẫu Excel
          </Button>
        </div>
        <label className="block space-y-0.5" htmlFor={noteInputId}>
          Ghi chú
          <input
            id={noteInputId}
            name="note"
            className={fieldClass}
            maxLength={500}
            value={impNote}
            onChange={(e) => setImpNote(e.target.value)}
          />
        </label>
        <div className="space-y-1">
          <label className="block space-y-0.5" htmlFor={fileInputId}>
            File .xlsx
            <input
              id={fileInputId}
              name="file"
              type="file"
              accept={LTTP_EXCEL_ACCEPT}
              className="mt-1 block w-full text-[11px] max-lg:min-h-11 max-lg:text-base"
              onChange={onFileChange}
            />
          </label>
          {impFile ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/60 px-2 py-1.5">
              <span className="font-medium">{impFile.name}</span>
              <span className="text-muted-foreground">{formatLttpExcelFileSize(impFile.size)}</span>
              <Button type="button" variant="ghost" className="h-8 text-xs max-lg:min-h-11" onClick={clearFile}>
                Chọn file khác
              </Button>
              <Button type="button" variant="ghost" className="h-8 text-xs max-lg:min-h-11" onClick={clearFile}>
                Gỡ file
              </Button>
            </div>
          ) : null}
          {status ? (
            <p role="status" aria-live="polite" className="text-xs">
              {lttpExcelImportStatusLabel(status)}
            </p>
          ) : null}
          {fileError ? (
            <p role="alert" className="text-xs text-destructive">
              {fileError}
            </p>
          ) : null}
        </div>

        {preview ? (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2 text-xs">
              <span>Đọc {preview.readCount}</span>
              <span>Cũ {preview.existingCount}</span>
              <span>Mới {preview.newCount}</span>
              {preview.priceChanges?.length ? (
                <button
                  type="button"
                  className="text-primary underline"
                  aria-haspopup="dialog"
                  onClick={() => dialogRef.current?.showModal()}
                >
                  {preview.priceChanges.length} đổi giá
                </button>
              ) : (
                <span>0 đổi giá</span>
              )}
            </div>
            {preview.problems?.length ? (
              <ul className="list-disc space-y-0.5 pl-4 text-destructive">
                {preview.problems.map((row) => (
                  <li key={`${row.rowNumber}-${row.code}-${row.message}`}>
                    Dòng {row.rowNumber}
                    {row.code ? ` · ${row.code}` : ""}: {row.message}
                  </li>
                ))}
              </ul>
            ) : null}
            {preview.items?.length ? (
              <StickyResponsiveTable ariaLabel="Xem trước nhập Excel" stickyLevel={2}>
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] uppercase text-muted-foreground">
                      <th className="px-2 py-1">Mã</th>
                      <th className="px-2 py-1">Tên</th>
                      <th className="px-2 py-1">ĐVT</th>
                      <th className="px-2 py-1 text-right">Giá TT</th>
                      <th className="px-2 py-1 text-right">TGSX</th>
                      <th className="px-2 py-1 text-right">Đối tác</th>
                      <th className="px-2 py-1">Loại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.items.map((row) => (
                      <tr key={`${row.rowNumber}-${row.code}`} className="border-t border-border/50">
                        <td className="px-2 py-1 font-mono">{row.code}</td>
                        <td className="px-2 py-1">{row.name}</td>
                        <td className="px-2 py-1">{row.measureUnit}</td>
                        <td className="px-2 py-1 text-right">{row.unitPrice != null ? formatVnd(row.unitPrice) : "—"}</td>
                        <td className="px-2 py-1 text-right">{row.tgsxPrice != null ? formatVnd(row.tgsxPrice) : "—"}</td>
                        <td className="px-2 py-1 text-right">
                          {row.partnerUnitPrice != null ? formatVnd(row.partnerUnitPrice) : "—"}
                        </td>
                        <td className="px-2 py-1">{row.action === "create" ? "Mới" : "Cũ"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </StickyResponsiveTable>
            ) : null}
          </div>
        ) : null}

        {canConfirm ? (
          <Button type="submit" className="gap-1.5 text-xs max-lg:min-h-11" disabled={saving}>
            {saving ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Upload className="size-3.5" aria-hidden />}
            Xác nhận lưu
          </Button>
        ) : null}
      </form>

      <dialog
        ref={dialogRef}
        aria-labelledby="lttp-import-changes-title"
        className="w-[min(42rem,calc(100vw-1.5rem))] rounded-xl border border-border bg-card p-4 text-xs max-lg:h-[100dvh] max-lg:max-h-[100dvh] max-lg:w-full max-lg:rounded-none"
      >
        <h1 id="lttp-import-changes-title" className="mb-2 text-sm font-medium">
          Mặt hàng đổi giá
        </h1>
        <div data-local-scroll="true" className="max-h-[min(70dvh,28rem)] overflow-auto overscroll-contain">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase text-muted-foreground">
                <th className="py-1">Mã</th>
                <th className="py-1 text-right">Giá cũ</th>
                <th className="py-1">Hiệu lực cũ</th>
                <th className="py-1 text-right">Giá mới</th>
                <th className="py-1">Ngày mới</th>
              </tr>
            </thead>
            <tbody>
              {(preview?.priceChanges || []).map((row) => (
                <tr key={`${row.code}-${row.commodityId ?? "new"}`} className="border-t border-border/50">
                  <td className="py-1">{row.code}</td>
                  <td className="py-1 text-right">{row.previousPrice != null ? formatVnd(row.previousPrice) : "—"}</td>
                  <td className="py-1">
                    {row.previousFrom || "—"}
                    {row.previousTo ? ` → ${row.previousTo}` : ""}
                  </td>
                  <td className="py-1 text-right">{formatVnd(row.newPrice)}</td>
                  <td className="py-1">{row.effectiveDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form method="dialog" className="mt-3">
          <Button type="submit" className="h-8 text-xs max-lg:min-h-11">
            Đóng
          </Button>
        </form>
      </dialog>
    </>
  );
}
