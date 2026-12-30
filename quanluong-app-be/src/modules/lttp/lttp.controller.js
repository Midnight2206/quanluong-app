import { z } from "zod";
import { prisma } from "../../infra/database/prisma/prisma.client.js";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import { respondCreated, respondSuccess } from "../../shared/utils/responders.js";
import {
  confirmLttpPriceExcelImport,
  previewLttpPriceExcelImport,
} from "./lttp-excel-import.service.js";
import {
  assertIssueSlipWriteAccess,
  buildPriceImportTemplateBuffer,
  createCommodity,
  createFoodGroup,
  createIssueSlip,
  createLttpSupplier,
  createPriceTable,
  deleteCommodity,
  deleteFoodGroup,
  deleteIssueSlip,
  deleteLttpSupplier,
  deletePriceTable,
  getCommodityById,
  getEffectivePrices,
  putLttpCommodityDefaultSupplier,
  getDailyOrderSummary,
  getIssueFormDefaults,
  getIssueSlipById,
  getRecipientDefaultUserByUnit,
  getNextIssueSlipSerial,
  getPriceTableById,
  listCommodities,
  listLttpSuppliers,
  listFoodGroupsCatalog,
  listFoodGroupsForSelect,
  listIssueSlips,
  listPriceTables,
  listRecipientDefaultUsersInScope,
  listBuyerDefaultsInScope,
  listBuyerUsers,
  listRecipientUsers,
  patchCommodity,
  patchFoodGroup,
  patchLttpSupplier,
  patchPriceTable,
  putRecipientDefaultUser,
  putBuyerDefaultForUnit,
  getAiAutoAcceptForUnit,
  putAiAutoAcceptForUnit,
  getWarehouseBuyerForUnit,
  putWarehouseBuyerForUnit,
  rewriteWarehouseSlipBuyers,
  getWarehouseStorekeeperForUnit,
  putWarehouseStorekeeperForUnit,
  resolveIssueSlipLine,
  resyncIssueSlipLinePricesFromEffectiveTable,
  updateIssueSlip,
  upsertIssueFormDefaults,
} from "./lttp.service.js";
import { commitIssueSlipAiDraft } from "./lttp-issue-slip-ai-draft-commit.js";
import {
  applyProposedDraftPatch,
  proposeIssueSlipAiDraftChat,
  undoLastDraftChatApply,
} from "./lttp-issue-slip-ai-draft-chat.js";
import {
  discardIssueSlipAiDraft,
  getIssueSlipAiDraft,
  listEditingIssueSlipAiDrafts,
  updateIssueSlipAiDraftLine,
} from "./lttp-issue-slip-ai-draft.js";
import {
  chatIssueSlipAi,
  commitIssueSlipAiMemory,
  confirmIssueSlipAiUomRule,
  linkIssueSlipAiMemory,
  suggestIssueSlipAi,
} from "./lttp-issue-slip-ai.service.js";
import { buildIssueSlipDocumentPdfBuffer } from "./lttp-issue-slip-document.service.js";
import { mergePdfBuffers } from "./lttp-pdf-merge.js";
import {
  canViewLttpPartnerPrice,
  omitPartnerPriceFields,
} from "./lttp-partner-price-access.js";

const importBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string().max(500).optional().nullable(),
  confirmOverwrite: z.boolean().optional(),
});

async function listFoodGroupsController(_req, res) {
  const rows = await listFoodGroupsForSelect();
  return respondSuccess(res, {
    message: "Đã tải nhóm LTTP",
    data: rows,
  });
}

async function listFoodGroupsCatalogController(_req, res) {
  const rows = await listFoodGroupsCatalog();
  return respondSuccess(res, {
    message: "Đã tải toàn bộ nhóm LTTP",
    data: rows,
  });
}

async function createFoodGroupController(req, res) {
  const row = await createFoodGroup(req.validatedBody);
  return respondCreated(res, {
    message: "Đã tạo nhóm",
    data: row,
  });
}

async function patchFoodGroupController(req, res) {
  const row = await patchFoodGroup(req.validatedParams.id, req.validatedBody);
  return respondSuccess(res, {
    message: "Đã cập nhật nhóm",
    data: row,
  });
}

async function deleteFoodGroupController(req, res) {
  await deleteFoodGroup(req.validatedParams.id);
  return respondSuccess(res, {
    message: "Đã xóa nhóm",
    data: null,
  });
}

async function listPriceBoardController(req, res) {
  const { listPriceBoard } = await import("./lttp-item-manage.service.js");
  const data = await listPriceBoard(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  return respondSuccess(res, { message: "Đã tải mặt hàng theo bộ lọc", data });
}

async function getItemManageController(req, res) {
  const { getItemManageDetail } = await import("./lttp-item-manage.service.js");
  const data = await getItemManageDetail(
    req.validatedParams.id,
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  return respondSuccess(res, { message: "Đã tải mặt hàng", data });
}

async function patchItemPriceController(req, res) {
  const { patchItemPrice } = await import("./lttp-item-manage.service.js");
  const data = await patchItemPrice(
    req.validatedParams.id,
    req.validatedBody,
    req.user,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Đã cập nhật giá mặt hàng", data });
}

async function listCommoditiesController(req, res) {
  const rows = await listCommodities(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã tải danh sách mặt hàng",
    data: rows,
  });
}

async function listLttpSuppliersController(req, res) {
  const rows = await listLttpSuppliers(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã tải danh sách đối tác cung cấp",
    data: rows,
  });
}

async function putLttpCommodityDefaultSupplierController(req, res) {
  const data = await putLttpCommodityDefaultSupplier(
    { commodityId: req.validatedParams.id, ...req.validatedBody },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  return respondSuccess(res, {
    message: "Đã cập nhật đối tác mặc định theo mặt hàng",
    data,
  });
}

async function createLttpSupplierController(req, res) {
  const row = await createLttpSupplier(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondCreated(res, {
    message: "Đã tạo đối tác",
    data: row,
  });
}

async function patchLttpSupplierController(req, res) {
  const row = await patchLttpSupplier(
    req.validatedParams.id,
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã cập nhật đối tác",
    data: row,
  });
}

async function deleteLttpSupplierController(req, res) {
  await deleteLttpSupplier(
    req.validatedParams.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã xóa đối tác",
    data: null,
  });
}

async function getCommodityController(req, res) {
  const row = await getCommodityById(
    req.validatedParams.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã tải mặt hàng",
    data: row,
  });
}

async function createCommodityController(req, res) {
  const row = await createCommodity(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondCreated(res, {
    message: "Đã tạo mặt hàng",
    data: row,
  });
}

async function patchCommodityController(req, res) {
  const row = await patchCommodity(
    req.validatedParams.id,
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  return respondSuccess(res, {
    message: "Đã cập nhật mặt hàng",
    data: row,
  });
}

async function deleteCommodityController(req, res) {
  await deleteCommodity(req.validatedParams.id, req.unitScope, req.effectiveUnitIds, req.dataScope);
  return respondSuccess(res, {
    message: "Đã xóa mặt hàng",
    data: null,
  });
}

async function effectivePricesController(req, res) {
  const data = await getEffectivePrices(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  const visible = canViewLttpPartnerPrice(req.user) ? data : omitPartnerPriceFields(data);
  return respondSuccess(res, {
    message: "Đã tải giá hiệu lực",
    data: visible,
  });
}

async function listPriceTablesController(req, res) {
  const rows = await listPriceTables(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã tải phiên bản bảng giá",
    data: rows,
  });
}

async function getPriceTableController(req, res) {
  const row = await getPriceTableById(
    req.validatedParams.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  const visible = canViewLttpPartnerPrice(req.user) ? row : omitPartnerPriceFields(row);
  return respondSuccess(res, {
    message: "Đã tải bảng giá",
    data: visible,
  });
}

async function createPriceTableController(req, res) {
  const row = await createPriceTable(
    { ...req.validatedBody, actorUserId: req.user?.id ?? null },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondCreated(res, {
    message: "Đã lưu bảng giá",
    data: row,
  });
}

async function patchPriceTableController(req, res) {
  const row = await patchPriceTable(
    req.validatedParams.id,
    { ...req.validatedBody, actorUserId: req.user?.id ?? null },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã cập nhật bảng giá",
    data: row,
  });
}

async function deletePriceTableController(req, res) {
  await deletePriceTable(req.validatedParams.id, req.unitScope, req.effectiveUnitIds, req.dataScope);
  return respondSuccess(res, {
    message: "Đã xóa phiên bản bảng giá",
    data: null,
  });
}

function parseImportBody(req) {
  const parsed = importBodySchema.safeParse({
    unitId: req.body?.unitId,
    effectiveDate: req.body?.effectiveDate,
    note: req.body?.note ?? null,
    confirmOverwrite: req.body?.confirmOverwrite === true || req.body?.confirmOverwrite === "true",
  });
  if (!parsed.success) {
    throw new AppError({
      message: "Cần unitId, effectiveDate (YYYY-MM-DD) và file .xlsx",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  if (!req.file?.buffer) {
    throw new AppError({
      message: "Thiếu file Excel",
      statusCode: 400,
      code: ERROR_CODES.VALIDATION_ERROR,
    });
  }
  return parsed.data;
}

async function previewPriceTableController(req, res) {
  const body = parseImportBody(req);
  const data = await previewLttpPriceExcelImport(
    {
      file: req.file,
      unitId: body.unitId,
      effectiveDate: body.effectiveDate,
      actor: req.user,
    },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã đọc file Excel",
    data,
  });
}

async function importPriceTableController(req, res) {
  const body = parseImportBody(req);
  const row = await confirmLttpPriceExcelImport(
    {
      file: req.file,
      unitId: body.unitId,
      effectiveDate: body.effectiveDate,
      note: body.note,
      confirmOverwrite: body.confirmOverwrite,
      actor: req.user,
    },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondCreated(res, {
    message: "Đã nhập bảng giá từ Excel",
    data: row,
  });
}

async function downloadPriceImportTemplateController(req, res) {
  const { unitId, date } = req.validatedQuery;
  const buffer = await buildPriceImportTemplateBuffer(
    { unitId, date },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  const safeDate = String(date).slice(0, 10);
  const filename = `lttp-mau-banggia-u${unitId}-${safeDate}.xlsx`;
  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  );
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(buffer);
}

async function listIssueSlipsController(req, res) {
  const data = await listIssueSlips(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  return respondSuccess(res, {
    message: "Đã tải danh sách phiếu xuất",
    data,
  });
}

async function getDailyOrderSummaryController(req, res) {
  const data = await getDailyOrderSummary(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã tổng hợp đặt hàng theo phiếu xuất",
    data,
  });
}

async function resolveIssueSlipLineController(req, res) {
  const data = await resolveIssueSlipLine(
    { unitId: req.validatedQuery.unitId, date: req.validatedQuery.date, code: req.validatedQuery.code },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  const visible = canViewLttpPartnerPrice(req.user) ? data : omitPartnerPriceFields(data);
  return respondSuccess(res, {
    message: "Đã tra mã mặt hàng & giá",
    data: visible,
  });
}

async function getIssueSlipController(req, res) {
  const row = await getIssueSlipById(
    req.validatedParams.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  return respondSuccess(res, {
    message: "Đã tải phiếu xuất",
    data: row,
  });
}

async function exportIssueSlipPdfController(req, res) {
  const row = await getIssueSlipById(
    req.validatedParams.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  const { buffer, fileName } = await buildIssueSlipDocumentPdfBuffer(row, {
    exportingUserProfile: req.user?.profile ?? null,
    exportingUserId: req.user?.id ?? null,
  });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${fileName}"`);
  res.send(buffer);
}

async function exportIssueSlipsPdfMergedController(req, res) {
  const rawIds = req.validatedBody.ids;
  const seen = new Set();
  const ids = [];
  for (const id of rawIds) {
    if (!seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  const buffers = [];
  const exportingUserProfile = req.user?.profile ?? null;
  const exportingUserId = req.user?.id ?? null;
  for (const id of ids) {
    const row = await getIssueSlipById(id, req.unitScope, req.effectiveUnitIds, req.dataScope, req.user);
    const { buffer } = await buildIssueSlipDocumentPdfBuffer(row, {
      exportingUserProfile,
      exportingUserId,
    });
    buffers.push(buffer);
  }
  const merged = await mergePdfBuffers(buffers);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="lttp-phieu-xuat-nhieu.pdf"`);
  res.send(merged);
}

async function suggestIssueSlipAiController(req, res) {
  const data = await suggestIssueSlipAi(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
    { actorUserId: req.user.id },
  );
  return respondSuccess(res, { message: "Đã tạo gợi ý phiếu xuất", data });
}

async function chatIssueSlipAiController(req, res) {
  const data = await chatIssueSlipAi(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondSuccess(res, { message: "Đã cập nhật gợi ý phiếu xuất", data });
}

async function commitIssueSlipAiMemoryController(req, res) {
  await commitIssueSlipAiMemory(
    {
      ...req.validatedBody,
      userId: req.user.id,
    },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondSuccess(res, { message: "Đã lưu preview AI phiếu xuất", data: null });
}

async function linkIssueSlipAiMemoryController(req, res) {
  const data = await linkIssueSlipAiMemory(
    {
      ...req.validatedBody,
      userId: req.user.id,
    },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondSuccess(res, { message: "Đã liên kết memory AI với phiếu xuất", data });
}

function assertDraftAccess(req, unitId) {
  assertIssueSlipWriteAccess(
    unitId,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
}

async function listIssueSlipAiDraftsController(req, res) {
  const { unitId, recipientUnitId, recipientUserId } = req.validatedQuery;
  assertDraftAccess(req, unitId);
  const data = await listEditingIssueSlipAiDrafts(prisma, {
    storageUnitId: req.dataScope.storageUnitId,
    recipientUnitId,
    recipientUserId,
  });
  return respondSuccess(res, { message: "Danh sách bản nháp AI đang sửa", data });
}

async function getIssueSlipAiDraftController(req, res) {
  const unitId = req.validatedQuery.unitId;
  assertDraftAccess(req, unitId);
  const data = await getIssueSlipAiDraft(prisma, {
    id: req.validatedParams.id,
    storageUnitId: req.dataScope.storageUnitId,
  });
  return respondSuccess(res, { message: "Đã tải bản nháp AI", data });
}

async function patchIssueSlipAiDraftLineController(req, res) {
  assertDraftAccess(req, req.validatedBody.unitId);
  const data = await updateIssueSlipAiDraftLine(prisma, {
    ...req.validatedBody,
    id: req.validatedParams.id,
    lineId: req.validatedParams.lineId,
    storageUnitId: req.dataScope.storageUnitId,
    actorUserId: req.user.id,
  });
  return respondSuccess(res, { message: "Đã sửa dòng bản nháp", data });
}

async function proposeIssueSlipAiDraftChatController(req, res) {
  assertDraftAccess(req, req.validatedBody.unitId);
  const data = await proposeIssueSlipAiDraftChat(prisma, {
    id: req.validatedParams.id,
    storageUnitId: req.dataScope.storageUnitId,
    message: req.validatedBody.message,
    lineIds: req.validatedBody.lineIds,
    actorUserId: req.user.id,
  });
  return respondSuccess(res, { message: "Đã tạo bản sửa từ chat", data });
}

async function applyIssueSlipAiDraftChatController(req, res) {
  assertDraftAccess(req, req.validatedBody.unitId);
  const data = await applyProposedDraftPatch(prisma, {
    id: req.validatedParams.id,
    storageUnitId: req.dataScope.storageUnitId,
    version: req.validatedBody.version,
    turnId: req.validatedBody.turnId,
    acceptRule: req.validatedBody.acceptRule,
    actorUserId: req.user.id,
  });
  return respondSuccess(res, { message: "Đã áp dụng sửa từ chat", data });
}

async function undoIssueSlipAiDraftChatController(req, res) {
  assertDraftAccess(req, req.validatedBody.unitId);
  const data = await undoLastDraftChatApply(prisma, {
    id: req.validatedParams.id,
    storageUnitId: req.dataScope.storageUnitId,
    version: req.validatedBody.version,
    actorUserId: req.user.id,
  });
  return respondSuccess(res, { message: "Đã hoàn tác lần sửa chat gần nhất", data });
}

async function commitIssueSlipAiDraftController(req, res) {
  assertDraftAccess(req, req.validatedBody.unitId);
  const data = await commitIssueSlipAiDraft(prisma, {
    id: req.validatedParams.id,
    storageUnitId: req.dataScope.storageUnitId,
    version: req.validatedBody.version,
    issueSlipId: req.validatedBody.issueSlipId,
    confirmAll: req.validatedBody.confirmAll,
    sessionId: req.validatedBody.sessionId,
    actorUserId: req.user.id,
  });
  return respondSuccess(res, { message: "Đã chốt phiếu và học lại", data });
}

async function discardIssueSlipAiDraftController(req, res) {
  assertDraftAccess(req, req.validatedBody.unitId);
  const data = await discardIssueSlipAiDraft(prisma, {
    id: req.validatedParams.id,
    storageUnitId: req.dataScope.storageUnitId,
    version: req.validatedBody.version,
  });
  return respondSuccess(res, { message: "Đã bỏ bản nháp AI", data });
}

async function confirmIssueSlipAiUomRuleController(req, res) {
  const data = await confirmIssueSlipAiUomRule(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondSuccess(res, { message: "Đã lưu quy đổi đơn vị", data });
}

async function createIssueSlipController(req, res) {
  const row = await createIssueSlip(
    req.validatedBody,
    req.user.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondCreated(res, {
    message: "Đã lưu phiếu xuất",
    data: row,
  });
}

async function deleteIssueSlipController(req, res) {
  await deleteIssueSlip(
    req.validatedParams.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondSuccess(res, {
    message: "Đã xóa phiếu xuất",
    data: null,
  });
}

async function updateIssueSlipController(req, res) {
  const row = await updateIssueSlip(
    req.validatedParams.id,
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondSuccess(res, {
    message: "Đã cập nhật phiếu xuất",
    data: row,
  });
}

async function resyncIssueSlipPricesController(req, res) {
  const row = await resyncIssueSlipLinePricesFromEffectiveTable(
    req.validatedParams.id,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.unitId,
  );
  return respondSuccess(res, {
    message: "Đã đồng bộ đơn giá các dòng theo bảng giá hiệu lực tại ngày phiếu",
    data: row,
  });
}

async function getNextIssueSlipSerialController(req, res) {
  const data = await getNextIssueSlipSerial(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Số dự kiến (quyển theo tháng/năm)", data });
}

async function getIssueFormDefaultsController(req, res) {
  const data = await getIssueFormDefaults(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Cấu hình mẫu in", data });
}

async function putIssueFormDefaultsController(req, res) {
  const data = await upsertIssueFormDefaults(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Đã lưu mẫu in", data });
}

async function getIssueSlipSignatureSettingsController(req, res) {
  const { getLttpIssueSlipSignatureSettings } = await import(
    "./lttp-issue-slip-signature-settings.service.js"
  );
  const data = await getLttpIssueSlipSignatureSettings(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Cài đặt chữ ký phiếu xuất", data });
}

async function putIssueSlipSignatureSettingsController(req, res) {
  const { upsertLttpIssueSlipSignatureSettings } = await import(
    "./lttp-issue-slip-signature-settings.service.js"
  );
  const data = await upsertLttpIssueSlipSignatureSettings(
    {
      ...req.validatedBody,
      updatedById: req.user.id,
      actorUser: req.user,
    },
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Đã lưu cài đặt chữ ký", data });
}

async function listIssueSlipApproverAdminsController(req, res) {
  const { listIssueSlipApproverAdmins } = await import(
    "./lttp-issue-slip-signature-settings.service.js"
  );
  const data = await listIssueSlipApproverAdmins(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Danh sách admin đơn vị (ứng viên người duyệt)",
    data,
  });
}

async function listBuyerUsersController(req, res) {
  const data = await listBuyerUsers(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
  );
  return respondSuccess(res, { message: "Danh sách user người mua theo đơn vị kho", data });
}

async function listRecipientUsersController(req, res) {
  const data = await listRecipientUsers(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
  );
  return respondSuccess(res, { message: "Danh sách user theo đơn vị", data });
}

async function getRecipientDefaultUserByUnitController(req, res) {
  const data = await getRecipientDefaultUserByUnit(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
  );
  return respondSuccess(res, { message: "Người nhận mặc định theo đơn vị nhận", data });
}

async function listRecipientDefaultUsersInScopeController(req, res) {
  const data = await listRecipientDefaultUsersInScope(req.effectiveUnitIds);
  return respondSuccess(res, { message: "Danh sách cấu hình theo đơn vị nhận", data });
}

async function putRecipientDefaultUserController(req, res) {
  const data = await putRecipientDefaultUser(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
  );
  return respondSuccess(res, { message: "Đã lưu địa chỉ đơn vị nhận", data });
}

async function listBuyerDefaultsInScopeController(req, res) {
  const data = await listBuyerDefaultsInScope(req.effectiveUnitIds);
  return respondSuccess(res, { message: "Danh sách cấu hình người mua theo đơn vị kho", data });
}

async function putBuyerDefaultForUnitController(req, res) {
  const data = await putBuyerDefaultForUnit(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã lưu người mua và áp dụng cho phiếu xuất",
    data,
  });
}

async function getAiAutoAcceptController(req, res) {
  const data = await getAiAutoAcceptForUnit(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Ngưỡng AI tự chốt mã", data });
}

async function putAiAutoAcceptController(req, res) {
  const data = await putAiAutoAcceptForUnit(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Đã lưu ngưỡng AI tự chốt mã", data });
}

async function getWarehouseBuyerController(req, res) {
  const data = await getWarehouseBuyerForUnit(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Người mua hiệu lực theo ngày", data });
}

async function putWarehouseBuyerController(req, res) {
  const data = await putWarehouseBuyerForUnit(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user.id,
  );
  return respondSuccess(res, {
    message: "Đã lưu người mua từ mốc ngày và cập nhật phiếu từ ngày đó",
    data,
  });
}

async function getWarehouseStorekeeperController(req, res) {
  const data = await getWarehouseStorekeeperForUnit(
    req.validatedQuery,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, { message: "Thủ kho hiệu lực theo tháng", data });
}

async function putWarehouseStorekeeperController(req, res) {
  const data = await putWarehouseStorekeeperForUnit(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
    req.user,
  );
  return respondSuccess(res, {
    message: "Đã lưu thủ kho từ tháng hiệu lực",
    data,
  });
}

async function rewriteWarehouseBuyerController(req, res) {
  const data = await rewriteWarehouseSlipBuyers(
    req.validatedBody,
    req.unitScope,
    req.effectiveUnitIds,
    req.dataScope,
  );
  return respondSuccess(res, {
    message: "Đã gán người mua cho toàn bộ phiếu của kho",
    data,
  });
}

export {
  chatIssueSlipAiController,
  commitIssueSlipAiMemoryController,
  createCommodityController,
  createFoodGroupController,
  suggestIssueSlipAiController,
  listIssueSlipAiDraftsController,
  getIssueSlipAiDraftController,
  patchIssueSlipAiDraftLineController,
  discardIssueSlipAiDraftController,
  proposeIssueSlipAiDraftChatController,
  applyIssueSlipAiDraftChatController,
  undoIssueSlipAiDraftChatController,
  commitIssueSlipAiDraftController,
  confirmIssueSlipAiUomRuleController,
  linkIssueSlipAiMemoryController,
  createIssueSlipController,
  createPriceTableController,
  deleteCommodityController,
  deleteFoodGroupController,
  deleteIssueSlipController,
  deletePriceTableController,
  downloadPriceImportTemplateController,
  effectivePricesController,
  getCommodityController,
  putLttpCommodityDefaultSupplierController,
  getIssueFormDefaultsController,
  getIssueSlipSignatureSettingsController,
  putIssueSlipSignatureSettingsController,
  listIssueSlipApproverAdminsController,
  getDailyOrderSummaryController,
  getRecipientDefaultUserByUnitController,
  getIssueSlipController,
  exportIssueSlipPdfController,
  exportIssueSlipsPdfMergedController,
  getNextIssueSlipSerialController,
  getPriceTableController,
  importPriceTableController,
  previewPriceTableController,
  listCommoditiesController,
  listPriceBoardController,
  getItemManageController,
  patchItemPriceController,
  listLttpSuppliersController,
  createLttpSupplierController,
  patchLttpSupplierController,
  deleteLttpSupplierController,
  listFoodGroupsCatalogController,
  listFoodGroupsController,
  listIssueSlipsController,
  listPriceTablesController,
  listRecipientDefaultUsersInScopeController,
  listRecipientUsersController,
  patchCommodityController,
  patchFoodGroupController,
  patchPriceTableController,
  putIssueFormDefaultsController,
  putRecipientDefaultUserController,
  listBuyerDefaultsInScopeController,
  listBuyerUsersController,
  putBuyerDefaultForUnitController,
  getAiAutoAcceptController,
  putAiAutoAcceptController,
  getWarehouseBuyerController,
  putWarehouseBuyerController,
  rewriteWarehouseBuyerController,
  getWarehouseStorekeeperController,
  putWarehouseStorekeeperController,
  resolveIssueSlipLineController,
  resyncIssueSlipPricesController,
  updateIssueSlipController,
};
