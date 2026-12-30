import { z } from "zod";

const idParam = z.coerce.number().int().positive();

const commodityQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
});

const priceBoardQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
  groupId: z.coerce.number().int().positive().optional(),
  supplierId: z.coerce.number().int().positive().optional(),
  name: z.string().max(255).optional(),
  code: z.string().max(64).optional(),
});

const itemManageQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
});

const patchItemPriceBodySchema = z.object({
  unitPrice: z.coerce.number().finite().min(0),
  tgsxPrice: z.coerce.number().finite().min(0).optional().nullable(),
  partnerUnitPrice: z.coerce.number().finite().min(0).optional().nullable(),
  defaultSupplierId: z.coerce.number().int().positive().nullable().optional(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  confirmOverwrite: z.boolean().optional(),
});

const commodityParamsSchema = z.object({
  id: idParam,
});

const createCommodityBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(255),
  measureUnit: z.string().min(1).max(64),
  /** Bỏ trống / không gửi → nhóm mặc định «Khác» (other) */
  groupId: z.coerce.number().int().positive().optional().nullable(),
  conversionRate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().finite().optional().nullable(),
  ),
  isActive: z.boolean().optional(),
});

const patchCommodityBodySchema = z.object({
  code: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(255).optional(),
  measureUnit: z.string().min(1).max(64).optional(),
  groupId: z.coerce.number().int().positive().optional().nullable(),
  conversionRate: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? undefined : v),
    z.coerce.number().finite().optional().nullable(),
  ),
  isActive: z.boolean().optional(),
});

const priceRowSchema = z.object({
  commodityId: z.coerce.number().int().positive(),
  unitPrice: z.coerce.number().finite(),
  tgsxPrice: z.coerce.number().finite().optional().nullable(),
  partnerUnitPrice: z.coerce.number().finite().optional().nullable(),
});

const createPriceTableBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  note: z.string().max(500).optional().nullable(),
  rows: z.array(priceRowSchema).min(1),
  confirmOverwrite: z.boolean().optional(),
});

const patchPriceTableBodySchema = z
  .object({
    effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
    note: z.string().max(500).optional().nullable(),
    rows: z.array(priceRowSchema).min(1).optional(),
  })
  .refine((o) => o.effectiveDate !== undefined || o.note !== undefined || o.rows !== undefined, {
    message: "Cần ít nhất một trường cập nhật",
  });

const effectiveQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
});

const listPriceTablesQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  from: z.string().optional(),
  to: z.string().optional(),
});

const priceTableParamsSchema = z.object({
  id: idParam,
});

const foodGroupIdParamsSchema = z.object({
  id: idParam,
});

const createFoodGroupBodySchema = z.object({
  code: z.string().min(1).max(64),
  name: z.string().min(1).max(191),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
});

const patchFoodGroupBodySchema = z
  .object({
    code: z.string().min(1).max(64).optional(),
    name: z.string().min(1).max(191).optional(),
    sortOrder: z.coerce.number().int().optional(),
    isActive: z.boolean().optional(),
  })
  .refine((o) => o.code !== undefined || o.name !== undefined || o.sortOrder !== undefined || o.isActive !== undefined, {
    message: "Cần ít nhất một trường cập nhật",
  });

const issueSlipLineInputSchema = z.object({
  commodityId: z.coerce.number().int().positive(),
  requiredQuantity: z.coerce.number().finite().nonnegative().nullable().optional(),
  quantity: z.coerce.number().finite().positive(),
  lttpSupplierId: z.coerce.number().int().positive(),
  priceKind: z
    .enum(["market", "tgsx"])
    .optional()
    .default("market"),
  lineNote: z.preprocess(
    (v) => (v === "" || v === undefined ? null : v),
    z.union([z.string().max(500), z.null()]).optional(),
  ),
});

const aiSuggestIssueSlipBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  prompt: z.string().trim().min(3).max(2000),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
  recipientUnitId: z.coerce.number().int().positive().optional().nullable(),
  recipientUserId: z.coerce.number().int().positive().optional().nullable(),
});

const aiChatIssueSlipBodySchema = z.object({
  sessionId: z.string().uuid(),
  unitId: z.coerce.number().int().positive(),
  message: z.string().trim().min(1).max(2000),
  currentPreview: z.record(z.any()).optional(),
  recipientUnitId: z.coerce.number().int().positive().optional().nullable(),
  recipientUserId: z.coerce.number().int().positive().optional().nullable(),
});

const aiMemoryCommitBodySchema = z.object({
  sessionId: z.string().uuid(),
  unitId: z.coerce.number().int().positive(),
  finalPreview: z.record(z.any()),
});

const aiLineSchema = z.object({
  commodityId: z.coerce.number().int().positive().optional().nullable(),
  quantity: z.union([z.coerce.number(), z.string()]).optional().nullable(),
  measureUnit: z.string().max(64).optional().nullable(),
  rawName: z.string().max(255).optional().nullable(),
  writtenQty: z.union([z.coerce.number(), z.string()]).optional().nullable(),
  writtenUom: z.string().max(64).optional().nullable(),
}).passthrough();

const aiMemoryLinkBodySchema = z.object({
  sessionId: z.string().uuid(),
  unitId: z.coerce.number().int().positive(),
  issueSlipId: z.coerce.number().int().positive(),
  recipientUnitId: z.coerce.number().int().positive().optional().nullable(),
  recipientUserId: z.coerce.number().int().positive().optional().nullable(),
  orderMessageId: z.coerce.number().int().positive().optional().nullable(),
  aiLines: z.array(aiLineSchema).max(80).optional(),
  confirmedLines: z.array(aiLineSchema).max(80).optional(),
});

const aiDraftQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  recipientUnitId: z.coerce.number().int().positive().optional(),
  recipientUserId: z.coerce.number().int().positive().optional(),
});

const aiDraftParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
});

const aiDraftLineParamsSchema = z.object({
  id: z.coerce.number().int().positive(),
  lineId: z.coerce.number().int().positive(),
});

const aiDraftLinePatchBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  version: z.coerce.number().int().positive(),
  source: z.enum(["choice", "manual"]),
  commodityId: z.coerce.number().int().positive().optional().nullable(),
  quantity: z.coerce.number().positive().optional(),
  measureUnit: z.string().trim().max(64).optional().nullable(),
  commodityName: z.string().max(255).optional().nullable(),
  code: z.string().max(64).optional().nullable(),
  lttpSupplierId: z.coerce.number().int().positive().optional().nullable(),
  unitPrice: z.coerce.number().optional().nullable(),
});

const aiDraftChatBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  message: z.string().trim().min(1).max(2000),
  lineIds: z.array(z.coerce.number().int().positive()).min(1).max(80),
});

const aiDraftChatApplyBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  version: z.coerce.number().int().positive(),
  turnId: z.coerce.number().int().positive(),
  acceptRule: z.boolean().optional(),
});

const aiDraftChatUndoBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  version: z.coerce.number().int().positive(),
});

const aiDraftCommitBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  version: z.coerce.number().int().positive(),
  issueSlipId: z.coerce.number().int().positive(),
  confirmAll: z.boolean().optional(),
  sessionId: z.string().uuid().optional().nullable(),
});

const aiDraftDiscardBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  version: z.coerce.number().int().positive(),
});

const aiUomRuleBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  recipientUnitId: z.coerce.number().int().positive(),
  commodityId: z.coerce.number().int().positive().optional().nullable(),
  fromUom: z.string().trim().min(1).max(64),
  factor: z.coerce.number().positive(),
});

const createIssueSlipBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  issueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional().nullable(),
  note: z.string().max(500).optional().nullable(),
  lines: z.array(issueSlipLineInputSchema).min(1).max(500),
  recipientUnitId: z.coerce.number().int().positive().optional().nullable(),
  recipientUserId: z.coerce.number().int().positive().optional().nullable(),
  recipientDisplayName: z.string().max(191).optional().nullable(),
  printLine1: z.string().max(255).optional().nullable(),
  printLine2: z.string().max(128).optional().nullable(),
  formMauSo: z.string().max(64).optional().nullable(),
  warehouseFrom: z.string().max(128).optional().nullable(),
  signerWriter: z.string().max(191).optional().nullable(),
  signerStorekeeper: z.string().max(191).optional().nullable(),
  signerRecipient: z.string().max(191).optional().nullable(),
  signerApprover: z.string().max(191).optional().nullable(),
  buyerUserId: z.coerce.number().int().positive().optional().nullable(),
  buyerDisplayName: z.string().max(191).optional().nullable(),
});

const updateIssueSlipBodySchema = z.object({
  note: z.string().max(500).optional().nullable(),
  receivedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional().nullable(),
  lines: z.array(issueSlipLineInputSchema).min(1).max(500),
  recipientUnitId: z.coerce.number().int().positive().optional().nullable(),
  recipientUserId: z.coerce.number().int().positive().optional().nullable(),
  recipientDisplayName: z.string().max(191).optional().nullable(),
  printLine1: z.string().max(255).optional().nullable(),
  printLine2: z.string().max(128).optional().nullable(),
  formMauSo: z.string().max(64).optional().nullable(),
  warehouseFrom: z.string().max(128).optional().nullable(),
  signerWriter: z.string().max(191).optional().nullable(),
  signerStorekeeper: z.string().max(191).optional().nullable(),
  signerRecipient: z.string().max(191).optional().nullable(),
  signerApprover: z.string().max(191).optional().nullable(),
  buyerUserId: z.coerce.number().int().positive().optional().nullable(),
  buyerDisplayName: z.string().max(191).optional().nullable(),
});

const listIssueSlipsQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  from: z
    .preprocess(
      (v) => (v === "" || v === undefined || v === null ? undefined : v),
      z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
    )
    .optional(),
  to: z
    .preprocess(
      (v) => (v === "" || v === undefined || v === null ? undefined : v),
      z.string().regex(/^\d{4}-\d{2}-\d{2}/).optional(),
    )
    .optional(),
  recipientUnitId: z
    .preprocess(
      (v) => (v === "" || v === undefined || v === null ? undefined : v),
      z.coerce.number().int().positive().optional(),
    )
    .optional(),
  page: z.coerce.number().int().min(1).optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
});

const issueSlipResolveQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  code: z.string().min(1).max(64),
});

const issueSlipIdParamsSchema = z.object({
  id: idParam,
});

const issueSlipPrintBatchBodySchema = z.object({
  ids: z.array(z.coerce.number().int().positive()).min(1).max(80),
});

const nextIssueSlipSerialQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
});

/** `all` | `none` (không chọn đối tác trên dòng) | id đối tác kho đang chọn. */
const dailyOrderSummaryQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/),
  supplierFilter: z
    .preprocess((v) => {
      if (v === "" || v === undefined || v === null) return "all";
      if (typeof v === "string") {
        const t = v.trim().toLowerCase();
        if (t === "" || t === "all") return "all";
        if (t === "none") return "none";
        const n = Number(v);
        if (Number.isInteger(n) && n > 0) return n;
      }
      if (typeof v === "number" && Number.isInteger(v) && v > 0) return v;
      return "all";
    }, z.union([z.literal("all"), z.literal("none"), z.number().int().positive()])),
});

const issueFormDefaultsQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
});

const issueSlipSignatureSettingsQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
});

const upsertIssueSlipSignatureSettingsBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  signatureBlock: z.any().optional().nullable(),
  extraFields: z
    .object({
      lyDoSuDung: z.string().max(500).optional().nullable(),
      nhanTaiKho: z.string().max(255).optional().nullable(),
    })
    .passthrough()
    .optional()
    .nullable(),
});

const upsertIssueFormDefaultsBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  printLine1: z.string().max(255).optional().nullable(),
  printLine2: z.string().max(128).optional().nullable(),
  formMauSo: z.string().max(64).optional().nullable(),
  warehouseFrom: z.string().max(128).optional().nullable(),
  signerWriter: z.string().max(191).optional().nullable(),
  signerApprover: z.string().max(191).optional().nullable(),
  defaultRecipientUnitId: z.coerce.number().int().positive().optional().nullable(),
  defaultRecipientUserId: z.coerce.number().int().positive().optional().nullable(),
  defaultBuyerUserId: z.coerce.number().int().positive().optional().nullable(),
});

const listRecipientUsersQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
});

const listBuyerUsersQuerySchema = listRecipientUsersQuerySchema;

const recipientDefaultByUnitQuerySchema = z.object({
  recipientUnitId: z.coerce.number().int().positive(),
});

const putRecipientDefaultUserBodySchema = z.object({
  recipientUnitId: z.coerce.number().int().positive(),
  userId: z.coerce.number().int().positive().optional().nullable(),
  address: z.string().max(500).optional().nullable(),
});

const putBuyerDefaultUserBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  userId: z.coerce.number().int().positive().optional().nullable(),
  /** Giữ field cho client cũ. Phiếu không còn gán hàng loạt qua endpoint này. */
  applyToAllSlips: z.boolean().optional(),
});

const aiAutoAcceptQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
});

const putAiAutoAcceptBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  percent: z.number().int().min(50).max(100).nullable(),
});

const warehouseBuyerQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const putWarehouseBuyerBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  userId: z.coerce.number().int().positive(),
  effectiveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const rewriteWarehouseBuyerBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  userId: z.coerce.number().int().positive(),
});

const warehouseStorekeeperQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const putWarehouseStorekeeperBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  userId: z.coerce.number().int().positive(),
  yearMonth: z.string().regex(/^\d{4}-\d{2}$/),
});

const lttpSupplierQuerySchema = z.object({
  unitId: z.coerce.number().int().positive(),
});

const putLttpCommodityDefaultSupplierBodySchema = z.object({
  lttpSupplierId: z.coerce.number().int().positive().optional().nullable(),
});

const lttpSupplierParamsSchema = z.object({
  id: idParam,
});

const createLttpSupplierBodySchema = z.object({
  unitId: z.coerce.number().int().positive(),
  name: z.string().min(1).max(255),
  representativeName: z.string().min(1).max(255),
  address: z.string().max(500).optional().nullable(),
  businessLicenseNo: z.string().max(64).optional().nullable(),
  taxCode: z.string().max(32).optional().nullable(),
  phone: z.string().max(32).optional().nullable(),
  email: z.string().max(255).optional().nullable(),
});

const patchLttpSupplierBodySchema = z.object({
  name: z.string().min(1).max(255).optional(),
  representativeName: z.string().min(1).max(255).optional(),
  address: z.string().max(500).optional().nullable(),
  businessLicenseNo: z.string().max(64).optional().nullable(),
  taxCode: z.string().max(32).optional().nullable(),
  phone: z.string().max(32).optional().nullable(),
  email: z.string().max(255).optional().nullable(),
});

export {
  commodityParamsSchema,
  commodityQuerySchema,
  priceBoardQuerySchema,
  itemManageQuerySchema,
  patchItemPriceBodySchema,
  createCommodityBodySchema,
  createFoodGroupBodySchema,
  dailyOrderSummaryQuerySchema,
  aiSuggestIssueSlipBodySchema,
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
  createIssueSlipBodySchema,
  createPriceTableBodySchema,
  effectiveQuerySchema,
  issueSlipIdParamsSchema,
  issueSlipPrintBatchBodySchema,
  issueFormDefaultsQuerySchema,
  issueSlipSignatureSettingsQuerySchema,
  upsertIssueSlipSignatureSettingsBodySchema,
  issueSlipResolveQuerySchema,
  listIssueSlipsQuerySchema,
  lttpSupplierQuerySchema,
  putLttpCommodityDefaultSupplierBodySchema,
  lttpSupplierParamsSchema,
  createLttpSupplierBodySchema,
  patchLttpSupplierBodySchema,
  listRecipientUsersQuerySchema,
  listBuyerUsersQuerySchema,
  nextIssueSlipSerialQuerySchema,
  listPriceTablesQuerySchema,
  patchCommodityBodySchema,
  patchFoodGroupBodySchema,
  patchPriceTableBodySchema,
  foodGroupIdParamsSchema,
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
};
