const LTTP_EXCEL_ACCEPT = ".xlsx";

const STATUS_LABELS = {
  sending: "Đang gửi file",
  reading: "Đang đọc dữ liệu",
  done: "Đã đọc xong",
  error: "Lỗi file",
};

function fileExtension(name) {
  const base = String(name || "").trim().toLowerCase();
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot) : "";
}

function describeLttpExcelFileChoice(file) {
  if (!file) {
    return { ok: false, message: "Chọn file .xlsx." };
  }
  const ext = fileExtension(file.name);
  if (ext === ".xls") {
    return {
      ok: false,
      message: "File .xls không được hỗ trợ. Mở bằng Excel và lưu thành .xlsx.",
    };
  }
  if (ext !== ".xlsx") {
    return {
      ok: false,
      message: "Chỉ nhận file .xlsx. Mở bằng Excel và lưu thành .xlsx.",
    };
  }
  return { ok: true, message: "" };
}

function lttpExcelImportStatusLabel(status) {
  return STATUS_LABELS[status] || "";
}

function formatLttpExcelFileSize(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function priceChangeCodeSet(priceChanges) {
  return new Set((priceChanges || []).map((row) => String(row?.code || "")));
}

function lttpExcelPreviewRowStatus(row, priceChanges) {
  if (row?.action === "create") return "Mới";
  const codes = priceChanges instanceof Set ? priceChanges : priceChangeCodeSet(priceChanges);
  if (codes.has(String(row?.code || ""))) return "Đổi giá";
  return "Cũ";
}

function filterLttpExcelPreviewItems(items, { filter = "all", query = "", priceChanges = [] } = {}) {
  const codes = priceChangeCodeSet(priceChanges);
  const needle = String(query || "").trim().toLowerCase();
  return (items || []).filter((row) => {
    const status = lttpExcelPreviewRowStatus(row, codes);
    if (filter === "new" && status !== "Mới") return false;
    if (filter === "old" && status !== "Cũ") return false;
    if (filter === "changed" && status !== "Đổi giá") return false;
    if (!needle) return true;
    const code = String(row?.code || "").toLowerCase();
    const name = String(row?.name || "").toLowerCase();
    return code.includes(needle) || name.includes(needle);
  });
}

export {
  LTTP_EXCEL_ACCEPT,
  describeLttpExcelFileChoice,
  filterLttpExcelPreviewItems,
  formatLttpExcelFileSize,
  lttpExcelImportStatusLabel,
  lttpExcelPreviewRowStatus,
};
