"use client";

import { useId, useRef, useState } from "react";
import { Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/Button";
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
  filterLttpExcelPreviewItems,
  formatLttpExcelFileSize,
  lttpExcelImportStatusLabel,
  lttpExcelPreviewRowStatus,
} from "./lttpPriceExcelImportHelpers";

const fieldClass = cn(inputClass, "mt-0.5 block max-lg:min-h-11 max-lg:text-base");
const PREVIEW_FILTERS = [
  { id: "all", label: "Tất cả" },
  { id: "new", label: "Mới" },
  { id: "old", label: "Cũ" },
  { id: "changed", label: "Đổi giá" },
];

function localYmd(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function statusBadgeClass(status) {
  if (status === "Mới") return "bg-success/15 text-success";
  if (status === "Đổi giá") return "bg-warning/15 text-warning";
  return "bg-muted text-muted-foreground";
}

export function LttpPriceExcelImport({ selectedUnitId }) {
  const { confirm } = useConfirm();
  const fileInputId = useId();
  const dateInputId = useId();
  const searchInputId = useId();
  const dialogRef = useRef(null);
  const fileInputRef = useRef(null);
  const [previewImport] = usePreviewLttpPriceTableMutation();
  const [confirmImport] = useImportLttpPriceTableMutation();
  const [impDate, setImpDate] = useState(() => localYmd());
  const [impFile, setImpFile] = useState(null);
  const [status, setStatus] = useState("");
  const [fileError, setFileError] = useState("");
  const [preview, setPreview] = useState(null);
  const [tplLoading, setTplLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [previewFilter, setPreviewFilter] = useState("all");
  const [previewQuery, setPreviewQuery] = useState("");

  const busy = status === "sending" || status === "reading";
  const canConfirm =
    status === "done" && Boolean(preview) && preview.validCount > 0 && preview.problemCount === 0 && !saving;
  const visibleItems = filterLttpExcelPreviewItems(preview?.items, {
    filter: previewFilter,
    query: previewQuery,
    priceChanges: preview?.priceChanges,
  });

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
      setPreviewFilter("all");
      setPreviewQuery("");
      setStatus("done");
    } catch (err) {
      setStatus("error");
      setFileError(err?.data?.message || "Không đọc được file.");
    }
  }

  async function applyChosenFile(file) {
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

  async function onFileChange(event) {
    const file = event.target.files?.[0] ?? null;
    event.target.value = "";
    await applyChosenFile(file);
  }

  function clearFile() {
    setImpFile(null);
    setPreview(null);
    setStatus("");
    setFileError("");
    setPreviewFilter("all");
    setPreviewQuery("");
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
        note: null,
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
            note: null,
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

  function onDropFile(event) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer?.files?.[0] ?? null;
    void applyChosenFile(file);
  }

  return (
    <>
      <form
        data-local-commit-form="true"
        className="w-full text-xs"
        aria-labelledby="lttp-excel-import-title"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirmSave();
        }}
      >
        <p id="lttp-excel-import-title" className="sr-only">
          Nhập Excel bảng giá
        </p>
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
          <div className="space-y-3 lg:sticky lg:top-4">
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
                {tplLoading ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : (
                  <Download className="size-3.5" aria-hidden />
                )}
                Tải mẫu Excel
              </Button>
            </div>

            <div
              className={cn(
                "rounded-lg border border-dashed border-border bg-card px-3 py-3",
                dragging && "border-primary bg-primary/5",
              )}
              onDragEnter={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={(event) => {
                if (event.currentTarget.contains(event.relatedTarget)) return;
                setDragging(false);
              }}
              onDrop={onDropFile}
            >
              <input
                ref={fileInputRef}
                id={fileInputId}
                name="file"
                type="file"
                accept={LTTP_EXCEL_ACCEPT}
                className="sr-only"
                tabIndex={-1}
                onChange={onFileChange}
              />
              {impFile ? (
                <div className="flex items-start gap-2">
                  <FileSpreadsheet className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{impFile.name}</p>
                    <p className="text-muted-foreground">{formatLttpExcelFileSize(impFile.size)}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <Button
                        type="button"
                        variant="secondary"
                        className="h-8 px-2.5 text-xs max-lg:min-h-11"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        Đổi file
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        className="h-8 px-2.5 text-xs max-lg:min-h-11"
                        onClick={clearFile}
                      >
                        Gỡ
                      </Button>
                    </div>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  className="flex w-full flex-col items-center justify-center gap-1.5 py-3 text-muted-foreground max-lg:min-h-11"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileSpreadsheet className="size-6" aria-hidden />
                  <span>Chọn file .xlsx</span>
                </button>
              )}
              {busy ? (
                <p role="status" aria-live="polite" className="mt-2 flex items-center gap-1.5">
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  {lttpExcelImportStatusLabel(status)}
                </p>
              ) : null}
              {fileError ? (
                <p role="alert" className="mt-2 text-destructive">
                  {fileError}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col rounded-lg border border-border bg-card">
              <div className="space-y-2 p-3">
                {preview ? (
                  <>
                    <div className="grid grid-cols-4 gap-1.5">
                      <div className="rounded-md bg-muted/60 px-1.5 py-1 text-center">
                        <p className="text-[10px] text-muted-foreground">Tổng đọc</p>
                        <p className="font-medium tabular-nums">{preview.readCount}</p>
                      </div>
                      <div className="rounded-md bg-muted/60 px-1.5 py-1 text-center">
                        <p className="text-[10px] text-muted-foreground">Cũ</p>
                        <p className="font-medium tabular-nums">{preview.existingCount}</p>
                      </div>
                      <div className="rounded-md bg-muted/60 px-1.5 py-1 text-center">
                        <p className="text-[10px] text-muted-foreground">Mới</p>
                        <p className="font-medium tabular-nums">{preview.newCount}</p>
                      </div>
                      {preview.priceChanges?.length ? (
                        <button
                          type="button"
                          className="rounded-md bg-warning/15 px-1.5 py-1 text-center text-warning max-lg:min-h-11"
                          aria-haspopup="dialog"
                          onClick={() => dialogRef.current?.showModal()}
                        >
                          <p className="text-[10px]">Đổi giá</p>
                          <p className="font-medium tabular-nums">{preview.priceChanges.length}</p>
                        </button>
                      ) : (
                        <div className="rounded-md bg-muted/60 px-1.5 py-1 text-center">
                          <p className="text-[10px] text-muted-foreground">Đổi giá</p>
                          <p className="font-medium tabular-nums">0</p>
                        </div>
                      )}
                    </div>
                    {preview.needsConfirmOverwrite ? (
                      <p className="rounded-md border border-warning/40 bg-warning/10 px-2 py-1.5 text-warning">
                        Ngày {impDate} đã có giá.
                      </p>
                    ) : null}
                    {preview.problems?.length ? (
                      <ul
                        data-local-scroll="true"
                        className="max-h-28 space-y-0.5 overflow-auto overscroll-contain text-destructive"
                      >
                        {preview.problems.map((row) => (
                          <li key={`${row.rowNumber}-${row.code}-${row.message}`}>
                            Dòng {row.rowNumber}
                            {row.code ? ` · ${row.code}` : ""}: {row.message}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </>
                ) : (
                  <p className="py-4 text-center text-muted-foreground">Chưa có dữ liệu xem trước</p>
                )}
              </div>
              <div className="border-t border-border p-3">
                <Button
                  type="submit"
                  className="h-9 w-full gap-1.5 text-xs max-lg:min-h-11"
                  disabled={!canConfirm}
                >
                  {saving ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <Upload className="size-3.5" aria-hidden />
                  )}
                  Xác nhận lưu
                </Button>
              </div>
            </div>
          </div>

          <div className="min-w-0">
            {preview?.items?.length ? (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex flex-wrap gap-1">
                    {PREVIEW_FILTERS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={previewFilter === opt.id}
                        className={cn(
                          "rounded-md border px-2 py-1 text-xs max-lg:min-h-11",
                          previewFilter === opt.id
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-foreground hover:bg-muted",
                        )}
                        onClick={() => setPreviewFilter(opt.id)}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <label className="sr-only" htmlFor={searchInputId}>
                    Tìm mã hoặc tên
                  </label>
                  <input
                    id={searchInputId}
                    type="search"
                    value={previewQuery}
                    placeholder="Mã hoặc tên"
                    className={cn(fieldClass, "mt-0 min-w-[10rem] flex-1")}
                    onChange={(e) => setPreviewQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.preventDefault();
                    }}
                  />
                </div>
                <div
                  data-local-scroll="true"
                  className="max-h-[min(70dvh,38rem)] overflow-auto overscroll-contain rounded-lg border border-border"
                  role="region"
                  aria-label="Xem trước nhập Excel"
                  tabIndex={0}
                >
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 bg-secondary">
                      <tr className="text-[10px] uppercase text-muted-foreground">
                        <th className="px-2 py-1.5">Mã</th>
                        <th className="px-2 py-1.5">Tên mặt hàng</th>
                        <th className="px-2 py-1.5">ĐVT</th>
                        <th className="px-2 py-1.5 text-right">Giá TT</th>
                        <th className="px-2 py-1.5 text-right">TGSX</th>
                        <th className="px-2 py-1.5 text-right">Đối tác</th>
                        <th className="px-2 py-1.5">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleItems.length ? (
                        visibleItems.map((row) => {
                          const rowStatus = lttpExcelPreviewRowStatus(row, preview.priceChanges);
                          return (
                            <tr key={`${row.rowNumber}-${row.code}`} className="border-t border-border/50">
                              <td className="px-2 py-1 font-mono">{row.code}</td>
                              <td className="px-2 py-1">{row.name}</td>
                              <td className="px-2 py-1">{row.measureUnit}</td>
                              <td className="px-2 py-1 text-right">
                                {row.unitPrice != null ? formatVnd(row.unitPrice) : "—"}
                              </td>
                              <td className="px-2 py-1 text-right">
                                {row.tgsxPrice != null ? formatVnd(row.tgsxPrice) : "—"}
                              </td>
                              <td className="px-2 py-1 text-right">
                                {row.partnerUnitPrice != null ? formatVnd(row.partnerUnitPrice) : "—"}
                              </td>
                              <td className="px-2 py-1">
                                <span
                                  className={cn(
                                    "inline-flex rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                                    statusBadgeClass(rowStatus),
                                  )}
                                >
                                  {rowStatus}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      ) : (
                        <tr>
                          <td colSpan={7} className="px-2 py-6 text-center text-muted-foreground">
                            Không có dòng
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div
                className="min-h-[12rem] rounded-lg border border-border bg-card"
                aria-hidden={!preview}
              />
            )}
          </div>
        </div>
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
