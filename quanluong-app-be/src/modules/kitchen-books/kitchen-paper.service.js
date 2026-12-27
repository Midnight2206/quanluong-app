/**
 * Trang giấy phiếu nhập, phiếu xuất bếp và sổ theo dõi.
 * Số lượng sổ tính từ hai phiếu. Không ghi thu chi vào phiếu.
 */
import { prisma } from "../../infra/database/prisma/prisma.client.js";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import {
  assertKitchenLogicalMatchesDataScope,
  assertKitchenWriteUnit,
  parseDateOnly,
} from "./kitchen-books-scope.helpers.js";
import { bookMmyyFromYmd } from "./kitchen-books-receipt-sync.service.js";
import { mergeLedgerSettings } from "./kitchen-ledger-settings.js";
import {
  addDaysYmd,
  canDeclareOpeningStock,
  daysOfMonth,
  expandReceiptRow,
  groupIssueLines,
  groupReceiptLines,
  issueQty,
  level2GuaranteeRejected,
  monthOf,
  negativeStarts,
  presentIssue,
  presentReceipt,
  propagateStock,
  slipNoFromDate,
} from "./kitchen-paper-book.js";

const FORM_CODE = "Mẫu 26: PNX-TMKH/QN25";
const DEFAULT_REASON = "Bảo đảm ăn tại bếp";
const DEFAULT_PLACE = "Lương thực - thực phẩm";

const receiptInclude = {
  lines: { include: { commodity: { include: { group: true } } }, orderBy: { id: "asc" } },
};

const issueInclude = {
  lines: { include: { commodity: { include: { group: true } } }, orderBy: { id: "asc" } },
};

function text(value, max = 191) {
  if (value == null) return null;
  const trimmed = String(value).trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

function ymdOf(value) {
  if (value == null) return "";
  if (typeof value === "string") return value.slice(0, 10);
  const date = new Date(value);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

function assertDay(unitId, scope, effectiveUnitIds, dataScope) {
  assertKitchenLogicalMatchesDataScope(unitId, dataScope);
  assertKitchenWriteUnit(unitId, scope, effectiveUnitIds);
}

function slotName(signatures, book, key) {
  const hit = (signatures?.[book] || []).find((row) => row?.key === key);
  return hit?.name || "";
}

async function loadContext(unitId) {
  const unit = await prisma.unit.findUnique({
    where: { id: Number(unitId) },
    select: { id: true, name: true, depth: true, parent: { select: { name: true } } },
  });
  const profile = typeof prisma.chungTuUnitProfile?.findUnique === "function"
    ? await prisma.chungTuUnitProfile.findUnique({ where: { unitId: Number(unitId) } })
    : null;
  const defaults = typeof prisma.lttpUnitIssueFormDefaults?.findUnique === "function"
    ? await prisma.lttpUnitIssueFormDefaults.findUnique({ where: { unitId: Number(unitId) } })
    : null;
  const settingsRow = typeof prisma.kitchenLedgerSettings?.findUnique === "function"
    ? await prisma.kitchenLedgerSettings.findUnique({ where: { unitId: Number(unitId) } })
    : null;
  const signatures = mergeLedgerSettings(settingsRow?.configJson).signatures;
  return {
    unitName: unit?.name || "",
    parentName: profile?.donViCapTren || unit?.parent?.name || "",
    warehouseName: defaults?.warehouseFrom || profile?.boPhan || "",
    formCode: defaults?.formMauSo || FORM_CODE,
    signatures,
    canEditGuarantee: Number(unit?.depth) === 0,
  };
}

function headerOf(ctx) {
  return {
    parentName: ctx.parentName,
    unitName: ctx.unitName,
    warehouseName: ctx.warehouseName,
    formCode: ctx.formCode,
  };
}

function receiptSigners(slip, ctx) {
  return [
    slip?.signerLap || slotName(ctx.signatures, "cktc", "nguoi_lap"),
    slip?.signerGiao || "",
    slip?.signerNhan || "",
    slip?.signerDuyet || slotName(ctx.signatures, "cktc", "thu_truong"),
  ];
}

function issueSigners(slip, ctx) {
  return [
    slip?.signerWriter || slotName(ctx.signatures, "cktc", "nguoi_lap"),
    slip?.signerRecipient || "",
    slip?.signerStorekeeper || slotName(ctx.signatures, "soNhapXuat", "quan_ly"),
    slip?.signerApprover || slotName(ctx.signatures, "cktc", "thu_truong"),
  ];
}

function receiptDto(date, slip, ctx) {
  const lines = groupReceiptLines(slip?.lines || []);
  const summary = presentReceipt(lines);
  return {
    date,
    header: headerOf(ctx),
    supplierName: slip?.supplierName || "",
    signers: receiptSigners(slip, ctx),
    lines,
    itemCount: summary.itemCount,
    total: summary.total,
    words: summary.words,
    canEditGuarantee: ctx.canEditGuarantee === true,
  };
}

function issueDto(date, slip, ctx) {
  const lines = groupIssueLines(slip?.lines || []);
  const summary = presentIssue(lines);
  return {
    date,
    header: headerOf(ctx),
    recipientName: slip?.recipientName || "",
    departmentName: slip?.departmentName || ctx.unitName,
    reason: slip?.reason || DEFAULT_REASON,
    receivePlace: slip?.receivePlace || DEFAULT_PLACE,
    signers: issueSigners(slip, ctx),
    lines,
    itemCount: summary.itemCount,
    total: summary.total,
    words: summary.words,
  };
}

async function assertCommodities(ids, storageUnitId) {
  const unique = [...new Set(ids.map(Number))];
  if (!unique.length) return;
  const rows = await prisma.lttpCommodity.findMany({
    where: { id: { in: unique }, unitId: storageUnitId },
    select: { id: true },
  });
  if (rows.length !== unique.length) {
    throw new AppError({
      message: "Có mặt hàng không thuộc kho của đơn vị",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
}

async function ensureReceiptHeader(tx, unitId, date, userId) {
  const receiptDate = parseDateOnly(date);
  const existing = await tx.kitchenReceiptSlip.findUnique({
    where: { unitId_receiptDate: { unitId, receiptDate } },
  });
  if (existing) return existing;
  const bookMmyy = bookMmyyFromYmd(date);
  await tx.kitchenReceiptSlipSerial.upsert({
    where: { unitId_bookMmyy: { unitId, bookMmyy } },
    create: { unitId, bookMmyy, lastSlipNo: 0 },
    update: {},
  });
  const serial = await tx.kitchenReceiptSlipSerial.update({
    where: { unitId_bookMmyy: { unitId, bookMmyy } },
    data: { lastSlipNo: { increment: 1 } },
  });
  return tx.kitchenReceiptSlip.create({
    data: {
      unitId,
      receiptDate,
      createdById: userId,
      bookMmyy,
      slipNo: serial.lastSlipNo,
    },
  });
}

async function getPaperReceipt(query, scope, effectiveUnitIds, dataScope) {
  const unitId = Number(query.unitId);
  assertDay(unitId, scope, effectiveUnitIds, dataScope);
  if (query.month && !query.date) {
    return getPaperReceiptMonth(unitId, query.month, dataScope);
  }
  const slip = await prisma.kitchenReceiptSlip.findUnique({
    where: { unitId_receiptDate: { unitId, receiptDate: parseDateOnly(query.date) } },
    include: receiptInclude,
  });
  const ctx = await loadContext(unitId);
  return receiptDto(query.date, slip, ctx);
}

async function getPaperReceiptMonth(unitId, month, dataScope) {
  const dates = daysOfMonth(month);
  const slips = await prisma.kitchenReceiptSlip.findMany({
    where: {
      unitId,
      receiptDate: { gte: parseDateOnly(dates[0]), lte: parseDateOnly(dates[dates.length - 1]) },
    },
    include: receiptInclude,
  });
  const byDate = new Map(slips.map((slip) => [ymdOf(slip.receiptDate), slip]));
  const ctx = await loadContext(dataScope.logicalUnitId);
  return {
    month,
    days: dates.map((date) => receiptDto(date, byDate.get(date) || null, ctx)),
  };
}

async function putPaperReceipt(body, userId, scope, effectiveUnitIds, dataScope) {
  const unitId = Number(body.unitId);
  assertDay(unitId, scope, effectiveUnitIds, dataScope);
  const ownerUnitId = dataScope.logicalUnitId;
  const unit = await prisma.unit.findUnique({
    where: { id: ownerUnitId },
    select: { depth: true },
  });
  const existing = await prisma.kitchenReceiptSlip.findUnique({
    where: { unitId_receiptDate: { unitId: ownerUnitId, receiptDate: parseDateOnly(body.date) } },
    include: { lines: true },
  });
  if (level2GuaranteeRejected(unit?.depth, body.lines, existing?.lines || [])) {
    throw new AppError({
      message: "Đơn vị cấp 2 không được ghi cột Trên bảo đảm. Cột này chỉ lấy từ phiếu xuất cấp trên.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  const expanded = (body.lines || []).flatMap((line) => expandReceiptRow(line));
  const level2 = Number(unit?.depth) !== 0;
  const writeLines = level2 ? expanded.filter((line) => line.lineSource === "unit_self") : expanded;
  await assertCommodities(writeLines.map((line) => line.commodityId), dataScope.storageUnitId);
  await prisma.$transaction(async (tx) => {
    const header = await ensureReceiptHeader(tx, ownerUnitId, body.date, userId);
    await tx.kitchenReceiptSlip.update({
      where: { id: header.id },
      data: {
        supplierName: text(body.supplierName),
        signerLap: text(body.signers?.[0]),
        signerGiao: text(body.signers?.[1]),
        signerNhan: text(body.signers?.[2]),
        signerDuyet: text(body.signers?.[3]),
      },
    });
    await tx.kitchenReceiptSlipLine.deleteMany({
      where: level2 ? { slipId: header.id, lineSource: "unit_self" } : { slipId: header.id },
    });
    if (writeLines.length) {
      await tx.kitchenReceiptSlipLine.createMany({
        data: writeLines.map((line) => ({
          slipId: header.id,
          commodityId: line.commodityId,
          quantity: String(line.quantity),
          unitPrice: String(line.unitPrice),
          tgsxPrice: line.tgsxPrice == null ? null : String(line.tgsxPrice),
          priceKind: line.priceKind,
          lineSource: line.lineSource,
          amount: String(line.amount),
          lineNote: text(line.lineNote, 500),
        })),
      });
    }
  });
  const { queueKitchenNotify, queueLevel2SlipCreated } = await import("../notifications/notifications.events.js");
  queueKitchenNotify({
    unitId: ownerUnitId,
    dateYmd: body.date,
    actorUserId: userId,
    kind: "receipt",
  });
  if (!existing) {
    const created = await prisma.kitchenReceiptSlip.findUnique({
      where: { unitId_receiptDate: { unitId: ownerUnitId, receiptDate: parseDateOnly(body.date) } },
      select: { id: true, slipNo: true, note: true },
    });
    if (created) {
      queueLevel2SlipCreated({
        unitId: ownerUnitId,
        dateYmd: body.date,
        slipNo: created.slipNo,
        note: created.note || body.note,
        href: `/so-sach-bep-an?tab=phieu-nhap-kho&date=${body.date}&ngay=${body.date}`,
        actorUserId: userId,
        title: "Phiếu nhập kho mới",
      });
    }
  }
  return getPaperReceipt({ unitId: ownerUnitId, date: body.date }, scope, effectiveUnitIds, dataScope);
}

async function ensureIssueHeader(tx, unitId, date, userId) {
  const issueDate = parseDateOnly(date);
  const existing = await tx.kitchenIssueSlip.findUnique({
    where: { unitId_issueDate: { unitId, issueDate } },
  });
  if (existing) return existing;
  return tx.kitchenIssueSlip.create({
    data: {
      unitId,
      issueDate,
      createdById: userId,
      bookMmyy: bookMmyyFromYmd(date),
      slipNo: Number(slipNoFromDate(date)),
    },
  });
}

async function getPaperIssue(query, scope, effectiveUnitIds, dataScope) {
  const unitId = Number(query.unitId);
  assertDay(unitId, scope, effectiveUnitIds, dataScope);
  if (query.month && !query.date) {
    return getPaperIssueMonth(unitId, query.month);
  }
  const slip = typeof prisma.kitchenIssueSlip?.findUnique === "function"
    ? await prisma.kitchenIssueSlip.findUnique({
      where: { unitId_issueDate: { unitId, issueDate: parseDateOnly(query.date) } },
      include: issueInclude,
    })
    : null;
  const ctx = await loadContext(unitId);
  return issueDto(query.date, slip, ctx);
}

async function getPaperIssueMonth(unitId, month) {
  const dates = daysOfMonth(month);
  const slips = await prisma.kitchenIssueSlip.findMany({
    where: {
      unitId,
      issueDate: { gte: parseDateOnly(dates[0]), lte: parseDateOnly(dates[dates.length - 1]) },
    },
    include: issueInclude,
  });
  const byDate = new Map(slips.map((slip) => [ymdOf(slip.issueDate), slip]));
  const ctx = await loadContext(unitId);
  return {
    month,
    days: dates.map((date) => issueDto(date, byDate.get(date) || null, ctx)),
  };
}

async function putPaperIssue(body, userId, scope, effectiveUnitIds, dataScope) {
  const unitId = Number(body.unitId);
  assertDay(unitId, scope, effectiveUnitIds, dataScope);
  const ownerUnitId = dataScope.logicalUnitId;
  const lines = (body.lines || [])
    .map((line) => ({
      commodityId: Number(line.commodityId),
      sang: Number(line.sang) || 0,
      trua: Number(line.trua) || 0,
      chieu: Number(line.chieu) || 0,
      unitPrice: Number(line.price) || 0,
      lineNote: text(line.lineNote, 500),
    }))
    .filter((line) => issueQty(line) !== 0);
  await assertCommodities(lines.map((line) => line.commodityId), dataScope.storageUnitId);
  const existingIssue = await prisma.kitchenIssueSlip.findUnique({
    where: { unitId_issueDate: { unitId: ownerUnitId, issueDate: parseDateOnly(body.date) } },
    select: { id: true },
  });
  await prisma.$transaction(async (tx) => {
    const header = await ensureIssueHeader(tx, ownerUnitId, body.date, userId);
    await tx.kitchenIssueSlip.update({
      where: { id: header.id },
      data: {
        recipientName: text(body.recipientName),
        departmentName: text(body.departmentName),
        reason: text(body.reason, 255),
        receivePlace: text(body.receivePlace),
        signerWriter: text(body.signers?.[0]),
        signerRecipient: text(body.signers?.[1]),
        signerStorekeeper: text(body.signers?.[2]),
        signerApprover: text(body.signers?.[3]),
      },
    });
    await tx.kitchenIssueSlipLine.deleteMany({ where: { slipId: header.id } });
    if (lines.length) {
      await tx.kitchenIssueSlipLine.createMany({
        data: lines.map((line) => ({
          slipId: header.id,
          commodityId: line.commodityId,
          sang: String(line.sang),
          trua: String(line.trua),
          chieu: String(line.chieu),
          unitPrice: String(line.unitPrice),
          lineNote: line.lineNote,
        })),
      });
    }
  });
  const { queueKitchenNotify, queueLevel2SlipCreated } = await import("../notifications/notifications.events.js");
  queueKitchenNotify({
    unitId: ownerUnitId,
    dateYmd: body.date,
    actorUserId: userId,
    kind: "issue",
  });
  if (!existingIssue) {
    const created = await prisma.kitchenIssueSlip.findUnique({
      where: { unitId_issueDate: { unitId: ownerUnitId, issueDate: parseDateOnly(body.date) } },
      select: { slipNo: true, note: true },
    });
    if (created) {
      queueLevel2SlipCreated({
        unitId: ownerUnitId,
        dateYmd: body.date,
        slipNo: created.slipNo,
        note: created.note || body.reason,
        href: `/so-sach-bep-an?tab=phieu-xuat-kho&date=${body.date}&ngay=${body.date}`,
        actorUserId: userId,
        title: "Phiếu xuất kho mới",
      });
    }
  }
  return getPaperIssue({ unitId: ownerUnitId, date: body.date }, scope, effectiveUnitIds, dataScope);
}

function catalogFromLine(line, sortBase) {
  const groupSort = line.commodity?.group?.sortOrder;
  return {
    name: line.commodity?.name || "",
    uom: line.commodity?.measureUnit || "",
    sort: Number.isFinite(groupSort) ? groupSort : sortBase,
    price: Number(line.unitPrice || line.price || 0),
  };
}

async function computePaperStock(unitId, month) {
  const monthDates = daysOfMonth(month);
  const monthEnd = parseDateOnly(monthDates[monthDates.length - 1]);
  const receipts = await prisma.kitchenReceiptSlip.findMany({
    where: { unitId, receiptDate: { lte: monthEnd } },
    include: receiptInclude,
  });
  const issues = typeof prisma.kitchenIssueSlip?.findMany === "function"
    ? await prisma.kitchenIssueSlip.findMany({
      where: { unitId, issueDate: { lte: monthEnd } },
      include: issueInclude,
    })
    : [];
  const movements = {};
  const catalog = {};
  let firstDate = monthDates[0];
  function touch(date, bucket, commodityId, qty, meta) {
    if (!movements[date]) movements[date] = { in: {}, out: {} };
    const prev = Number(movements[date][bucket][commodityId] || 0);
    movements[date][bucket][commodityId] = prev + qty;
    if (!catalog[commodityId]) catalog[commodityId] = meta;
    if (date < firstDate) firstDate = date;
  }
  for (const slip of receipts) {
    const date = ymdOf(slip.receiptDate);
    for (const line of slip.lines || []) {
      const qty = Number(line.quantity);
      if (!qty) continue;
      touch(date, "in", String(line.commodityId), qty, catalogFromLine(line, 1000));
    }
  }
  for (const slip of issues) {
    const date = ymdOf(slip.issueDate);
    for (const line of slip.lines || []) {
      const qty = issueQty(line);
      if (!qty) continue;
      touch(date, "out", String(line.commodityId), qty, catalogFromLine(line, 1000));
    }
  }
  const chainEnd = monthDates[monthDates.length - 1];
  const dates = [];
  for (let cursor = firstDate; cursor <= chainEnd; cursor = addDaysYmd(cursor, 1)) {
    dates.push(cursor);
  }
  const opening = await loadOpening(unitId, catalog);
  const propagated = propagateStock({
    dates,
    movements,
    catalog,
    openingById: opening.byId,
  });
  const runs = negativeStarts(propagated.days);
  const monthDays = propagated.days.filter((day) => monthOf(day.date) === month);
  const markers = {};
  for (const day of monthDays) {
    markers[day.date] = { hasData: day.hasData, negative: day.negativeCount > 0 };
  }
  const slipCount = await countKitchenSlips(unitId);
  return {
    month,
    days: monthDays,
    markers,
    negatives: runs.filter((run) => run.dates.some((date) => monthOf(date) === month)),
    canDeclareOpening: canDeclareOpeningStock(slipCount),
    openingLines: opening.lines,
  };
}

async function getPaperStock(query, scope, effectiveUnitIds, dataScope) {
  const unitId = Number(query.unitId);
  assertDay(unitId, scope, effectiveUnitIds, dataScope);
  return computePaperStock(unitId, query.month);
}

async function countKitchenSlips(unitId) {
  const receipts = await prisma.kitchenReceiptSlip.count({ where: { unitId } });
  const issues = typeof prisma.kitchenIssueSlip?.count === "function"
    ? await prisma.kitchenIssueSlip.count({ where: { unitId } })
    : 0;
  return receipts + issues;
}

async function loadOpening(unitId, catalog) {
  if (typeof prisma.kitchenOpeningBalance?.findUnique !== "function") {
    return { byId: {}, lines: [] };
  }
  const row = await prisma.kitchenOpeningBalance.findUnique({
    where: { unitId },
    include: {
      lines: { include: { commodity: { include: { group: true } } } },
    },
  });
  const byId = {};
  const lines = [];
  for (const line of row?.lines || []) {
    const id = String(line.commodityId);
    byId[id] = Number(line.quantity);
    if (catalog && !catalog[id]) catalog[id] = catalogFromLine(line, 0);
    lines.push({
      commodityId: line.commodityId,
      name: line.commodity?.name || "",
      uom: line.commodity?.measureUnit || "",
      quantity: Number(line.quantity),
      price: Number(line.unitPrice),
    });
  }
  return { byId, lines };
}

async function getPaperOpening(query, scope, effectiveUnitIds, dataScope) {
  const unitId = Number(query.unitId);
  assertDay(unitId, scope, effectiveUnitIds, dataScope);
  const slipCount = await countKitchenSlips(unitId);
  const opening = await loadOpening(unitId);
  return {
    canDeclare: canDeclareOpeningStock(slipCount),
    lines: opening.lines,
  };
}

async function putPaperOpening(body, userId, scope, effectiveUnitIds, dataScope) {
  const unitId = Number(body.unitId);
  assertDay(unitId, scope, effectiveUnitIds, dataScope);
  const ownerUnitId = dataScope.logicalUnitId;
  if (!canDeclareOpeningStock(await countKitchenSlips(ownerUnitId))) {
    throw new AppError({
      message: "Đã có phiếu. Tồn đầu kỳ đã khóa, không sửa tay.",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  const lines = (body.lines || [])
    .map((line) => ({
      commodityId: Number(line.commodityId),
      quantity: Number(line.quantity) || 0,
      unitPrice: Number(line.price) || 0,
    }))
    .filter((line) => line.quantity > 0);
  await assertCommodities(lines.map((line) => line.commodityId), dataScope.storageUnitId);
  await prisma.$transaction(async (tx) => {
    await tx.kitchenOpeningBalance.upsert({
      where: { unitId: ownerUnitId },
      create: { unitId: ownerUnitId, createdById: userId },
      update: { createdById: userId },
    });
    await tx.kitchenOpeningBalanceLine.deleteMany({ where: { unitId: ownerUnitId } });
    if (lines.length) {
      await tx.kitchenOpeningBalanceLine.createMany({
        data: lines.map((line) => ({
          unitId: ownerUnitId,
          commodityId: line.commodityId,
          quantity: String(line.quantity),
          unitPrice: String(line.unitPrice),
        })),
      });
    }
  });
  return getPaperOpening({ unitId: ownerUnitId }, scope, effectiveUnitIds, dataScope);
}

/** Dòng xuất ăn đưa vào sổ nhập xuất hiện có. Thiếu bảng thì trả mảng rỗng. */
async function loadMealSlipLines(unitId, ledgerDate) {
  if (typeof prisma.kitchenIssueSlip?.findUnique !== "function") return [];
  const slip = await prisma.kitchenIssueSlip.findUnique({
    where: { unitId_issueDate: { unitId, issueDate: ledgerDate } },
    include: { lines: { include: { commodity: true } } },
  });
  return (slip?.lines || []).map((line) => ({
    commodityId: line.commodityId,
    name: line.commodity?.name || "",
    uom: line.commodity?.measureUnit || "",
    unitPrice: line.unitPrice == null ? "0" : String(line.unitPrice),
    qty: String(issueQty(line)),
  })).filter((line) => Number(line.qty) > 0);
}

export {
  getPaperIssue,
  getPaperOpening,
  getPaperReceipt,
  computePaperStock,
  getPaperStock,
  loadMealSlipLines,
  putPaperIssue,
  putPaperOpening,
  putPaperReceipt,
};
