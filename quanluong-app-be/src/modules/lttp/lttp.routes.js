import express from "express";
import multer from "multer";
import { AppError } from "../../errors/app-error.js";
import { ERROR_CODES } from "../../errors/error-codes.js";
import { lttpExcelImportAccessMiddleware } from "./lttp-excel-import-access.js";
import { LTTP_EXCEL_MAX_BYTES } from "./lttp-excel-file-guard.js";
import { asyncHandler } from "../../shared/utils/async-handler.js";
import { authMiddleware } from "../../middlewares/auth.middleware.js";
import { effectiveUnitScopeMiddleware } from "../../middlewares/effective-unit-scope.middleware.js";
import { unitScopeMiddleware } from "../../middlewares/unit-scope.middleware.js";
import { permissionMiddleware } from "../../middlewares/permission.middleware.js";
import { superadminMiddleware } from "../../middlewares/superadmin.middleware.js";
import { validateRequest } from "../../middlewares/validate-request.middleware.js";
import { unitDataScopeMiddleware } from "../../middlewares/unit-data-scope.middleware.js";
import {
  lttpIssueSlipAiChatRateLimit,
  lttpIssueSlipAiMemoryWriteRateLimit,
  lttpIssueSlipAiSuggestRateLimit,
} from "../../middlewares/lttp-issue-slip-ai-rate-limit.middleware.js";
import { DATA_SCOPE_KINDS } from "../../shared/data-scope/data-scope.registry.js";
import { getIssueSlipUnitIdById } from "./lttp.service.js";
import {
  createCommodityController,
  createFoodGroupController,
  createIssueSlipController,
  chatIssueSlipAiController,
  commitIssueSlipAiMemoryController,
  createLttpSupplierController,
  createPriceTableController,
  deleteCommodityController,
  deleteFoodGroupController,
  deleteIssueSlipController,
  deleteLttpSupplierController,
  deletePriceTableController,
  downloadPriceImportTemplateController,
  effectivePricesController,
  exportIssueSlipPdfController,
  exportIssueSlipsPdfMergedController,
  getCommodityController,
  getIssueFormDefaultsController,
  getIssueSlipSignatureSettingsController,
  putIssueSlipSignatureSettingsController,
  listIssueSlipApproverAdminsController,
  getDailyOrderSummaryController,
  getIssueSlipController,
  getNextIssueSlipSerialController,
  getPriceTableController,
  getRecipientDefaultUserByUnitController,
  importPriceTableController,
  previewPriceTableController,
  listCommoditiesController,
  listPriceBoardController,
  getItemManageController,
  patchItemPriceController,
  listLttpSuppliersController,
  listFoodGroupsCatalogController,
  listFoodGroupsController,
  listIssueSlipsController,
  listPriceTablesController,
  listRecipientDefaultUsersInScopeController,
  listBuyerDefaultsInScopeController,
  listBuyerUsersController,
  listRecipientUsersController,
  patchCommodityController,
  patchFoodGroupController,
  patchLttpSupplierController,
  putLttpCommodityDefaultSupplierController,
  patchPriceTableController,
  putIssueFormDefaultsController,
  putRecipientDefaultUserController,
  putBuyerDefaultForUnitController,
  getAiAutoAcceptController,
  putAiAutoAcceptController,
  getWarehouseBuyerController,
  putWarehouseBuyerController,
  getWarehouseStorekeeperController,
  putWarehouseStorekeeperController,
  rewriteWarehouseBuyerController,
  resolveIssueSlipLineController,
  resyncIssueSlipPricesController,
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
  updateIssueSlipController,
} from "./lttp.controller.js";
import { LTTP_ROUTE_DEFINITIONS } from "./lttp.route-definitions.js";
import {
  commodityParamsSchema,
  commodityQuerySchema,
  priceBoardQuerySchema,
  itemManageQuerySchema,
  patchItemPriceBodySchema,
  createCommodityBodySchema,
  createLttpSupplierBodySchema,
  createFoodGroupBodySchema,
  aiChatIssueSlipBodySchema,
  aiMemoryCommitBodySchema,
  aiMemoryLinkBodySchema,
  aiUomRuleBodySchema,
  aiDraftQuerySchema,
  aiDraftParamsSchema,
  aiDraftLineParamsSchema,
  aiDraftLinePatchBodySchema,
  aiDraftDiscardBodySchema,
  aiDraftChatBodySchema,
  aiDraftChatApplyBodySchema,
  aiDraftChatUndoBodySchema,
  aiDraftCommitBodySchema,
  aiSuggestIssueSlipBodySchema,
  createIssueSlipBodySchema,
  createPriceTableBodySchema,
  effectiveQuerySchema,
  foodGroupIdParamsSchema,
  issueFormDefaultsQuerySchema,
  issueSlipSignatureSettingsQuerySchema,
  upsertIssueSlipSignatureSettingsBodySchema,
  issueSlipIdParamsSchema,
  issueSlipPrintBatchBodySchema,
  issueSlipResolveQuerySchema,
  dailyOrderSummaryQuerySchema,
  listIssueSlipsQuerySchema,
  listRecipientUsersQuerySchema,
  listBuyerUsersQuerySchema,
  nextIssueSlipSerialQuerySchema,
  listPriceTablesQuerySchema,
  lttpSupplierQuerySchema,
  putLttpCommodityDefaultSupplierBodySchema,
  lttpSupplierParamsSchema,
  patchCommodityBodySchema,
  patchFoodGroupBodySchema,
  patchLttpSupplierBodySchema,
  patchPriceTableBodySchema,
  priceTableParamsSchema,
  putRecipientDefaultUserBodySchema,
  putBuyerDefaultUserBodySchema,
  aiAutoAcceptQuerySchema,
  putAiAutoAcceptBodySchema,
  warehouseBuyerQuerySchema,
  putWarehouseBuyerBodySchema,
  rewriteWarehouseBuyerBodySchema,
  warehouseStorekeeperQuerySchema,
  putWarehouseStorekeeperBodySchema,
  recipientDefaultByUnitQuerySchema,
  updateIssueSlipBodySchema,
  upsertIssueFormDefaultsBodySchema,
} from "./lttp.validator.js";

const lttpRouter = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: LTTP_EXCEL_MAX_BYTES },
});

function lttpExcelUploadMiddleware(req, res, next) {
  upload.single("file")(req, res, (err) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      next(
        new AppError({
          message: "File Excel tối đa 8MB.",
          statusCode: 413,
          code: ERROR_CODES.VALIDATION_ERROR,
        }),
      );
      return;
    }
    next(err);
  });
}

const routePermissions = Object.fromEntries(
  LTTP_ROUTE_DEFINITIONS.map((d) => [d.key, d.permission.code]),
);

const LTTP_GROUP = DATA_SCOPE_KINDS.LTTP_FOOD_GROUP.code;
const LTTP_COMM = DATA_SCOPE_KINDS.LTTP_COMMODITY.code;
const LTTP_PRICE = DATA_SCOPE_KINDS.LTTP_PRICE_TABLE.code;

/** Khi thiếu unitId / X-Target-Unit-Id: lấy unitId kho từ chính phiếu xuất. */
async function resolveIssueSlipLogicalUnitFromParams(req) {
  const id = req.validatedParams?.id ?? req.params?.id;
  return getIssueSlipUnitIdById(id);
}

async function resolveIssueSlipLogicalUnitFromPrintBatch(req) {
  const ids = req.validatedBody?.ids;
  const first = Array.isArray(ids) ? ids[0] : null;
  return getIssueSlipUnitIdById(first);
}

lttpRouter.use(authMiddleware);
lttpRouter.use(unitScopeMiddleware);
lttpRouter.use(effectiveUnitScopeMiddleware);

lttpRouter.get(
  "/food-groups/catalog",
  unitDataScopeMiddleware({ dataKind: LTTP_GROUP }),
  permissionMiddleware([routePermissions.foodGroupsCatalog]),
  superadminMiddleware,
  asyncHandler(listFoodGroupsCatalogController),
);

lttpRouter.get(
  "/food-groups",
  unitDataScopeMiddleware({ dataKind: LTTP_GROUP }),
  permissionMiddleware([routePermissions.listFoodGroups]),
  asyncHandler(listFoodGroupsController),
);

lttpRouter.post(
  "/food-groups",
  validateRequest({ body: createFoodGroupBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_GROUP }),
  permissionMiddleware([routePermissions.createFoodGroup]),
  superadminMiddleware,
  asyncHandler(createFoodGroupController),
);

lttpRouter.patch(
  "/food-groups/:id",
  validateRequest({
    params: foodGroupIdParamsSchema,
    body: patchFoodGroupBodySchema,
  }),
  unitDataScopeMiddleware({ dataKind: LTTP_GROUP }),
  permissionMiddleware([routePermissions.patchFoodGroup]),
  superadminMiddleware,
  asyncHandler(patchFoodGroupController),
);

lttpRouter.delete(
  "/food-groups/:id",
  validateRequest({ params: foodGroupIdParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_GROUP }),
  permissionMiddleware([routePermissions.deleteFoodGroup]),
  superadminMiddleware,
  asyncHandler(deleteFoodGroupController),
);

lttpRouter.get(
  "/prices/effective",
  validateRequest({ query: effectiveQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE, asOfQueryKeys: ["date"] }),
  permissionMiddleware([routePermissions.effectivePrices]),
  asyncHandler(effectivePricesController),
);

lttpRouter.get(
  "/issue-slips/resolve",
  validateRequest({ query: issueSlipResolveQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, asOfQueryKeys: ["date"] }),
  permissionMiddleware([routePermissions.resolveIssueSlipLine]),
  asyncHandler(resolveIssueSlipLineController),
);

lttpRouter.get(
  "/issue-slips/daily-order-summary",
  validateRequest({ query: dailyOrderSummaryQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, asOfQueryKeys: ["date"] }),
  permissionMiddleware([routePermissions.dailyOrderSummary]),
  asyncHandler(getDailyOrderSummaryController),
);

lttpRouter.get(
  "/issue-slips",
  validateRequest({ query: listIssueSlipsQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, asOfQueryKeys: ["from", "to"] }),
  permissionMiddleware([routePermissions.listIssueSlips]),
  asyncHandler(listIssueSlipsController),
);

lttpRouter.post(
  "/issue-slips",
  validateRequest({ body: createIssueSlipBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.createIssueSlip]),
  asyncHandler(createIssueSlipController),
);

lttpRouter.post(
  "/issue-slips/ai-suggest",
  validateRequest({ body: aiSuggestIssueSlipBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.aiSuggestIssueSlip]),
  lttpIssueSlipAiSuggestRateLimit,
  asyncHandler(suggestIssueSlipAiController),
);

lttpRouter.post(
  "/issue-slips/ai-chat",
  validateRequest({ body: aiChatIssueSlipBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.aiChatIssueSlip]),
  lttpIssueSlipAiChatRateLimit,
  asyncHandler(chatIssueSlipAiController),
);

lttpRouter.post(
  "/issue-slips/ai-memory/commit",
  validateRequest({ body: aiMemoryCommitBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.aiMemoryCommitIssueSlip]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(commitIssueSlipAiMemoryController),
);

lttpRouter.get(
  "/issue-slips/ai-drafts",
  validateRequest({ query: aiDraftQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.listIssueSlipAiDrafts]),
  asyncHandler(listIssueSlipAiDraftsController),
);

lttpRouter.get(
  "/issue-slips/ai-drafts/:id",
  validateRequest({ params: aiDraftParamsSchema, query: aiDraftQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.getIssueSlipAiDraft]),
  asyncHandler(getIssueSlipAiDraftController),
);

lttpRouter.patch(
  "/issue-slips/ai-drafts/:id/lines/:lineId",
  validateRequest({ params: aiDraftLineParamsSchema, body: aiDraftLinePatchBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.patchIssueSlipAiDraftLine]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(patchIssueSlipAiDraftLineController),
);

lttpRouter.post(
  "/issue-slips/ai-drafts/:id/chat",
  validateRequest({ params: aiDraftParamsSchema, body: aiDraftChatBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.chatIssueSlipAiDraft]),
  lttpIssueSlipAiChatRateLimit,
  asyncHandler(proposeIssueSlipAiDraftChatController),
);

lttpRouter.post(
  "/issue-slips/ai-drafts/:id/chat/apply",
  validateRequest({ params: aiDraftParamsSchema, body: aiDraftChatApplyBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.applyIssueSlipAiDraftChat]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(applyIssueSlipAiDraftChatController),
);

lttpRouter.post(
  "/issue-slips/ai-drafts/:id/chat/undo",
  validateRequest({ params: aiDraftParamsSchema, body: aiDraftChatUndoBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.undoIssueSlipAiDraftChat]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(undoIssueSlipAiDraftChatController),
);

lttpRouter.post(
  "/issue-slips/ai-drafts/:id/commit",
  validateRequest({ params: aiDraftParamsSchema, body: aiDraftCommitBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.commitIssueSlipAiDraft]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(commitIssueSlipAiDraftController),
);

lttpRouter.post(
  "/issue-slips/ai-drafts/:id/discard",
  validateRequest({ params: aiDraftParamsSchema, body: aiDraftDiscardBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.discardIssueSlipAiDraft]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(discardIssueSlipAiDraftController),
);

lttpRouter.post(
  "/issue-slips/ai-uom-rule",
  validateRequest({ body: aiUomRuleBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.aiUomRuleIssueSlip]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(confirmIssueSlipAiUomRuleController),
);

lttpRouter.post(
  "/issue-slips/ai-memory/link",
  validateRequest({ body: aiMemoryLinkBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.aiMemoryLinkIssueSlip]),
  lttpIssueSlipAiMemoryWriteRateLimit,
  asyncHandler(linkIssueSlipAiMemoryController),
);

lttpRouter.get(
  "/issue-slips/next-serial",
  validateRequest({ query: nextIssueSlipSerialQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, asOfQueryKeys: ["date"] }),
  permissionMiddleware([routePermissions.nextIssueSlipSerial]),
  asyncHandler(getNextIssueSlipSerialController),
);

lttpRouter.get(
  "/issue-form-defaults",
  validateRequest({ query: issueFormDefaultsQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.getIssueFormDefaults]),
  asyncHandler(getIssueFormDefaultsController),
);

lttpRouter.put(
  "/issue-form-defaults",
  validateRequest({ body: upsertIssueFormDefaultsBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.putIssueFormDefaults]),
  asyncHandler(putIssueFormDefaultsController),
);

lttpRouter.get(
  "/issue-slip-signature-settings",
  validateRequest({ query: issueSlipSignatureSettingsQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.getIssueSlipSignatureSettings]),
  asyncHandler(getIssueSlipSignatureSettingsController),
);

lttpRouter.put(
  "/issue-slip-signature-settings",
  validateRequest({ body: upsertIssueSlipSignatureSettingsBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.putIssueSlipSignatureSettings]),
  asyncHandler(putIssueSlipSignatureSettingsController),
);

lttpRouter.get(
  "/issue-slip-approver-admins",
  validateRequest({ query: issueSlipSignatureSettingsQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.listIssueSlipApproverAdmins]),
  asyncHandler(listIssueSlipApproverAdminsController),
);

lttpRouter.get(
  "/recipient-users",
  validateRequest({ query: listRecipientUsersQuerySchema }),
  permissionMiddleware([routePermissions.listRecipientUsers]),
  asyncHandler(listRecipientUsersController),
);

lttpRouter.get(
  "/receiving-default-recipient",
  validateRequest({ query: recipientDefaultByUnitQuerySchema }),
  permissionMiddleware([routePermissions.getRecipientDefaultUser]),
  asyncHandler(getRecipientDefaultUserByUnitController),
);

lttpRouter.get(
  "/receiving-default-recipients",
  permissionMiddleware([routePermissions.listRecipientDefaultUsers]),
  asyncHandler(listRecipientDefaultUsersInScopeController),
);

lttpRouter.put(
  "/receiving-default-recipient",
  validateRequest({ body: putRecipientDefaultUserBodySchema }),
  permissionMiddleware([routePermissions.putRecipientDefaultUser]),
  asyncHandler(putRecipientDefaultUserController),
);

lttpRouter.get(
  "/buyer-users",
  validateRequest({ query: listBuyerUsersQuerySchema }),
  permissionMiddleware([routePermissions.listBuyerUsers]),
  asyncHandler(listBuyerUsersController),
);

lttpRouter.get(
  "/buyer-default-users",
  permissionMiddleware([routePermissions.listBuyerDefaultUsers]),
  asyncHandler(listBuyerDefaultsInScopeController),
);

lttpRouter.put(
  "/buyer-default-user",
  validateRequest({ body: putBuyerDefaultUserBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.putBuyerDefaultUser]),
  asyncHandler(putBuyerDefaultForUnitController),
);

lttpRouter.get(
  "/ai-auto-accept",
  validateRequest({ query: aiAutoAcceptQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.getAiAutoAccept]),
  asyncHandler(getAiAutoAcceptController),
);

lttpRouter.put(
  "/ai-auto-accept",
  validateRequest({ body: putAiAutoAcceptBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.putAiAutoAccept]),
  asyncHandler(putAiAutoAcceptController),
);

lttpRouter.get(
  "/warehouse-buyer",
  validateRequest({ query: warehouseBuyerQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.getWarehouseBuyer]),
  asyncHandler(getWarehouseBuyerController),
);

lttpRouter.put(
  "/warehouse-buyer",
  validateRequest({ body: putWarehouseBuyerBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.putWarehouseBuyer]),
  asyncHandler(putWarehouseBuyerController),
);

lttpRouter.get(
  "/warehouse-storekeeper",
  validateRequest({ query: warehouseStorekeeperQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.getWarehouseStorekeeper]),
  asyncHandler(getWarehouseStorekeeperController),
);

lttpRouter.put(
  "/warehouse-storekeeper",
  validateRequest({ body: putWarehouseStorekeeperBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.putWarehouseStorekeeper]),
  asyncHandler(putWarehouseStorekeeperController),
);

lttpRouter.post(
  "/warehouse-buyer/rewrite-all",
  validateRequest({ body: rewriteWarehouseBuyerBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.rewriteWarehouseBuyer]),
  asyncHandler(rewriteWarehouseBuyerController),
);

lttpRouter.post(
  "/issue-slips/print-pdfs",
  validateRequest({ body: issueSlipPrintBatchBodySchema }),
  unitDataScopeMiddleware({
    dataKind: LTTP_COMM,
    resolveLogicalUnitFallback: resolveIssueSlipLogicalUnitFromPrintBatch,
  }),
  permissionMiddleware([routePermissions.printIssueSlipsPdfMerged]),
  asyncHandler(exportIssueSlipsPdfMergedController),
);

lttpRouter.get(
  "/issue-slips/:id/print-pdf",
  validateRequest({ params: issueSlipIdParamsSchema }),
  unitDataScopeMiddleware({
    dataKind: LTTP_COMM,
    recordIdParam: "id",
    resolveLogicalUnitFallback: resolveIssueSlipLogicalUnitFromParams,
  }),
  permissionMiddleware([routePermissions.printIssueSlipPdf]),
  asyncHandler(exportIssueSlipPdfController),
);

lttpRouter.get(
  "/issue-slips/:id",
  validateRequest({ params: issueSlipIdParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.getIssueSlip]),
  asyncHandler(getIssueSlipController),
);

lttpRouter.post(
  "/issue-slips/:id/resync-prices",
  validateRequest({ params: issueSlipIdParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.resyncIssueSlipPrices]),
  asyncHandler(resyncIssueSlipPricesController),
);

lttpRouter.put(
  "/issue-slips/:id",
  validateRequest({ params: issueSlipIdParamsSchema, body: updateIssueSlipBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.updateIssueSlip]),
  asyncHandler(updateIssueSlipController),
);

lttpRouter.delete(
  "/issue-slips/:id",
  validateRequest({ params: issueSlipIdParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.deleteIssueSlip]),
  asyncHandler(deleteIssueSlipController),
);

lttpRouter.get(
  "/commodities",
  validateRequest({ query: commodityQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.listCommodities]),
  asyncHandler(listCommoditiesController),
);

lttpRouter.get(
  "/commodities/price-board",
  validateRequest({ query: priceBoardQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.listPriceBoard]),
  asyncHandler(listPriceBoardController),
);

lttpRouter.get(
  "/commodities/:id/manage",
  validateRequest({ params: commodityParamsSchema, query: itemManageQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id", validatedUnitIdOnly: true }),
  permissionMiddleware([routePermissions.getItemManage]),
  asyncHandler(getItemManageController),
);

lttpRouter.patch(
  "/commodities/:id/price",
  validateRequest({ params: commodityParamsSchema, body: patchItemPriceBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id", validatedUnitIdOnly: true }),
  permissionMiddleware([routePermissions.patchItemPrice]),
  asyncHandler(patchItemPriceController),
);

lttpRouter.get(
  "/commodities/:id",
  validateRequest({ params: commodityParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.getCommodity]),
  asyncHandler(getCommodityController),
);

lttpRouter.post(
  "/commodities",
  validateRequest({ body: createCommodityBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.createCommodity]),
  asyncHandler(createCommodityController),
);

lttpRouter.patch(
  "/commodities/:id",
  validateRequest({
    params: commodityParamsSchema,
    body: patchCommodityBodySchema,
  }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.patchCommodity]),
  asyncHandler(patchCommodityController),
);

lttpRouter.put(
  "/commodities/:id/default-lttp-supplier",
  validateRequest({
    params: commodityParamsSchema,
    body: putLttpCommodityDefaultSupplierBodySchema,
  }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.putLttpCommodityDefaultSupplier]),
  asyncHandler(putLttpCommodityDefaultSupplierController),
);

lttpRouter.delete(
  "/commodities/:id",
  validateRequest({ params: commodityParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.deleteCommodity]),
  asyncHandler(deleteCommodityController),
);

lttpRouter.get(
  "/suppliers",
  validateRequest({ query: lttpSupplierQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.listLttpSuppliers]),
  asyncHandler(listLttpSuppliersController),
);

lttpRouter.post(
  "/suppliers",
  validateRequest({ body: createLttpSupplierBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM }),
  permissionMiddleware([routePermissions.createLttpSupplier]),
  asyncHandler(createLttpSupplierController),
);

lttpRouter.patch(
  "/suppliers/:id",
  validateRequest({
    params: lttpSupplierParamsSchema,
    body: patchLttpSupplierBodySchema,
  }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.patchLttpSupplier]),
  asyncHandler(patchLttpSupplierController),
);

lttpRouter.delete(
  "/suppliers/:id",
  validateRequest({ params: lttpSupplierParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_COMM, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.deleteLttpSupplier]),
  asyncHandler(deleteLttpSupplierController),
);

lttpRouter.get(
  "/price-tables",
  validateRequest({ query: listPriceTablesQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE }),
  permissionMiddleware([routePermissions.listPriceTables]),
  asyncHandler(listPriceTablesController),
);

lttpRouter.get(
  "/price-tables/import-template",
  validateRequest({ query: effectiveQuerySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE, asOfQueryKeys: ["date"] }),
  permissionMiddleware([routePermissions.downloadPriceImportTemplate]),
  lttpExcelImportAccessMiddleware,
  asyncHandler(downloadPriceImportTemplateController),
);

lttpRouter.post(
  "/price-tables/import-preview",
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE }),
  permissionMiddleware([routePermissions.previewPriceTableImport]),
  lttpExcelImportAccessMiddleware,
  lttpExcelUploadMiddleware,
  asyncHandler(previewPriceTableController),
);

lttpRouter.post(
  "/price-tables/import",
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE }),
  permissionMiddleware([routePermissions.importPriceTable]),
  lttpExcelImportAccessMiddleware,
  lttpExcelUploadMiddleware,
  asyncHandler(importPriceTableController),
);

lttpRouter.post(
  "/price-tables",
  validateRequest({ body: createPriceTableBodySchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE }),
  permissionMiddleware([routePermissions.createPriceTable]),
  asyncHandler(createPriceTableController),
);

lttpRouter.get(
  "/price-tables/:id",
  validateRequest({ params: priceTableParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.getPriceTable]),
  asyncHandler(getPriceTableController),
);

lttpRouter.patch(
  "/price-tables/:id",
  validateRequest({
    params: priceTableParamsSchema,
    body: patchPriceTableBodySchema,
  }),
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.patchPriceTable]),
  asyncHandler(patchPriceTableController),
);

lttpRouter.delete(
  "/price-tables/:id",
  validateRequest({ params: priceTableParamsSchema }),
  unitDataScopeMiddleware({ dataKind: LTTP_PRICE, recordIdParam: "id" }),
  permissionMiddleware([routePermissions.deletePriceTable]),
  asyncHandler(deletePriceTableController),
);

export { lttpRouter };
