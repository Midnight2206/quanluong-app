import { prisma } from "../../infra/database/prisma/prisma.client.js";
import { CHUNG_TU_AGGREGATION_MODES } from "./chung-tu-category.constants.js";
import { formatSystemPersonName } from "./chung-tu-signature-catalog.js";
import { resolveNvqlRecipient } from "../../shared/users/nvql-recipient.service.js";
import { currentYearMonth } from "../../shared/users/user-unit-term.js";

function resolveRecipientPersonName(nvqlUser, snapshotName = "") {
  const fromNvql =
    String(nvqlUser?.profile?.fullName ?? "").trim() ||
    String(nvqlUser?.username ?? "").trim();
  if (fromNvql) return fromNvql;
  return String(snapshotName ?? "").trim();
}

function buildRecipientUnitFillFields(nvqlUser, donVi = "", address = "", snapshotName = "") {
  const nguoiNhanHang = resolveRecipientPersonName(nvqlUser, snapshotName);
  const person = formatSystemPersonName(nvqlUser);
  const diaChi =
    String(address ?? "").trim() ||
    String(nvqlUser?.profile?.department ?? "").trim();
  return {
    nguoiNhanHang,
    nguoiNhan: nguoiNhanHang,
    donVi,
    diaChi,
    signatureName: person?.signatureName ?? nguoiNhanHang,
    recipientUserId: nvqlUser?.id ?? null,
  };
}

/**
 * @param {number[]} recipientUnitIds
 * @param {{ asOfDate?: string|Date, snapshotByUnitId?: Map<number, string> }} [options]
 * @returns {Promise<Map<number, { nguoiNhanHang: string, nguoiNhan: string, donVi: string, diaChi: string, signatureName: string }>>}
 */
export async function loadRecipientUnitFillMap(recipientUnitIds, options = {}) {
  const ids = [...new Set((recipientUnitIds ?? []).map(Number).filter((id) => id > 0))];
  const map = new Map();
  if (!ids.length) return map;

  const asOfDate = options.asOfDate ?? `${currentYearMonth()}-01`;
  const snapshotByUnitId = options.snapshotByUnitId instanceof Map ? options.snapshotByUnitId : new Map();

  const [addressRows, units] = await Promise.all([
    prisma.lttpRecipientUnitDefaultUser.findMany({
      where: { recipientUnitId: { in: ids } },
      select: { recipientUnitId: true, address: true },
    }),
    prisma.unit.findMany({
      where: { id: { in: ids } },
      select: { id: true, name: true },
    }),
  ]);

  const nameByUnitId = new Map(
    units.map((unit) => [Number(unit.id), String(unit.name ?? "").trim()]),
  );
  const addressByUnitId = new Map(
    addressRows.map((row) => [Number(row.recipientUnitId), row.address ?? ""]),
  );

  for (const id of ids) {
    const nvql = await resolveNvqlRecipient({ unitId: id, asOfDate });
    map.set(
      id,
      buildRecipientUnitFillFields(
        nvql.user,
        nameByUnitId.get(id) ?? "",
        addressByUnitId.get(id) ?? "",
        snapshotByUnitId.get(id) ?? "",
      ),
    );
  }
  return map;
}

export function mergeRecipientUnitFillFields(target, fillFields) {
  if (!target || !fillFields) return target;
  target.nguoiNhanHang = fillFields.nguoiNhanHang ?? "";
  target.nguoiNhan = fillFields.nguoiNhan ?? fillFields.nguoiNhanHang ?? "";
  // donVi = đơn vị cấp mình from creating user profile — do not overwrite with recipient unit.
  target.diaChi = fillFields.diaChi ?? "";
  target.signatureName = fillFields.signatureName ?? "";
  target.recipientUserId = fillFields.recipientUserId ?? target.recipientUserId ?? null;
  if (fillFields.donVi && !String(target.recipientUnitName ?? "").trim()) {
    target.recipientUnitName = fillFields.donVi;
  }
  return target;
}

/**
 * Gắn người nhận / đơn vị cho từng sheet khi gộp theo đơn vị hoặc theo ngày.
 * @param {{ sheetContexts?: object[], aggregationMode?: string }} monthly
 */
export async function attachRecipientUnitFillToMonthlyContexts(monthly, { aggregationMode } = {}) {
  const mode = String(aggregationMode ?? "").trim();
  if (
    mode !== CHUNG_TU_AGGREGATION_MODES.BY_UNIT &&
    mode !== CHUNG_TU_AGGREGATION_MODES.BY_DAY
  ) {
    return monthly;
  }

  const unitIds = (monthly?.sheetContexts ?? [])
    .map((ctx) => Number(ctx.recipientUnitId))
    .filter((id) => id > 0);
  const fillMap = new Map();
  for (const ctx of monthly?.sheetContexts ?? []) {
    const uid = Number(ctx.recipientUnitId);
    if (!(uid > 0)) continue;
    const asOfDate = ctx.periodDate || ctx.issueDate || `${currentYearMonth()}-01`;
    const snapshot = String(ctx.recipientDisplayName ?? "").trim();
    const one = await loadRecipientUnitFillMap([uid], {
      asOfDate,
      snapshotByUnitId: snapshot ? new Map([[uid, snapshot]]) : undefined,
    });
    fillMap.set(uid, one.get(uid));
  }

  for (const ctx of monthly?.sheetContexts ?? []) {
    const uid = Number(ctx.recipientUnitId);
    const fill =
      fillMap.get(uid) ??
      ({
        nguoiNhanHang: "",
        nguoiNhan: "",
        donVi: "",
        diaChi: "",
        signatureName: "",
        recipientUserId: null,
      });
    mergeRecipientUnitFillFields(ctx, fill);
    if (fill?.donVi && !String(ctx.recipientUnitName ?? "").trim()) {
      ctx.recipientUnitName = fill.donVi;
    }
  }
  return monthly;
}

/**
 * @param {{ recipientUnitId?: number|null, recipientDisplayName?: string|null, recipientUnit?: { name?: string|null }|null }} slip
 */
export async function resolveRecipientUnitFillForSlip(slip) {
  const uid = Number(slip?.recipientUnitId);
  const unitName = String(slip?.recipientUnit?.name ?? "").trim();
  if (!Number.isInteger(uid) || uid <= 0) {
    const nguoiNhanHang = String(slip?.recipientDisplayName ?? "").trim();
    return {
      nguoiNhanHang,
      nguoiNhan: nguoiNhanHang,
      diaChi: "",
      signatureName: nguoiNhanHang,
      recipientUserId: null,
      ...(unitName ? { recipientUnitName: unitName } : {}),
    };
  }
  const asOfDate = slip?.issueDate || slip?.receivedDate || `${currentYearMonth()}-01`;
  const snapshot = String(slip?.recipientDisplayName ?? "").trim();
  const fillMap = await loadRecipientUnitFillMap([uid], {
    asOfDate,
    snapshotByUnitId: snapshot ? new Map([[uid, snapshot]]) : undefined,
  });
  const base = fillMap.get(uid) ?? buildRecipientUnitFillFields(undefined, unitName, "", snapshot);
  const nguoiNhanHang = base.nguoiNhanHang || snapshot || "";
  return {
    nguoiNhanHang,
    nguoiNhan: nguoiNhanHang,
    diaChi: base.diaChi ?? "",
    signatureName: nguoiNhanHang ? base.signatureName || nguoiNhanHang : base.signatureName,
    recipientUserId: base.recipientUserId ?? null,
    recipientUnitName: unitName || base.donVi || "",
  };
}
