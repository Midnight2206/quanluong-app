import { resolveStorekeeperForUnitAtDate } from "../../shared/users/storekeeper-term.service.js";
import { loadUserSignatureDataUrl } from "../auth/signature.service.js";
import { LTTP_ISSUE_SLIP_SIGNATURE_IMAGE_LAYOUT } from "../lttp/lttp-issue-slip-signature-image-layout.js";

async function resolvePxkStorekeeperFill({ unitId, asOfDate, fallbackName = "" } = {}) {
  const resolved = await resolveStorekeeperForUnitAtDate(unitId, asOfDate);
  if (resolved.assigned) {
    const name = resolved.signatureName || resolved.name || "";
    return {
      signerThird: name,
      thuKho: name,
      storekeeperUserId: resolved.userId,
      storekeeperAssigned: true,
    };
  }
  const fallback = String(fallbackName ?? "").trim();
  return {
    signerThird: fallback,
    thuKho: fallback,
    storekeeperUserId: null,
    storekeeperAssigned: false,
  };
}

async function attachPxkStorekeeperFill(context, unitId) {
  if (!context || typeof context !== "object") {
    return context;
  }
  const asOfDate = context.periodDate || context.issueDate || context.ngayChungTu || null;
  const fill = await resolvePxkStorekeeperFill({
    unitId,
    asOfDate,
    fallbackName: context.signerThird || context.thuKho || "",
  });
  context.signerThird = fill.signerThird;
  context.thuKho = fill.thuKho;
  context.storekeeperUserId = fill.storekeeperUserId;
  context.storekeeperAssigned = fill.storekeeperAssigned;
  if (Array.isArray(context.sheetContexts)) {
    for (const sheet of context.sheetContexts) {
      await attachPxkStorekeeperFill(sheet, unitId);
    }
  }
  return context;
}

function materializePxkThuKhoSignatureBlock(signatureBlock, context) {
  if (!signatureBlock || typeof signatureBlock !== "object") return signatureBlock;
  if (!context?.storekeeperAssigned) return signatureBlock;
  const rawSlots = Array.isArray(signatureBlock.slots) ? signatureBlock.slots : [];
  const existingSlot =
    rawSlots.find(
      (slot) => slot && typeof slot === "object" && String(slot.key ?? "").trim() === "thu_kho",
    ) ?? null;
  const name = String(context.thuKho || context.signerThird || "").trim();
  const lockedSlot = {
    ...(existingSlot && typeof existingSlot === "object" ? existingSlot : {}),
    key: "thu_kho",
    label: existingSlot?.label || "THỦ KHO",
    col: Number.isFinite(Number(existingSlot?.col)) ? Number(existingSlot.col) : 0,
    col_span: Number.isFinite(Number(existingSlot?.col_span)) ? Number(existingSlot.col_span) : 1,
    source: "static",
    static_name: name,
    locked: true,
    show_date_line: Boolean(existingSlot?.show_date_line),
  };
  const otherSlots = rawSlots.filter(
    (slot) => !(slot && typeof slot === "object" && String(slot.key ?? "").trim() === "thu_kho"),
  );
  const thuKhoFirst = existingSlot
    ? rawSlots.map((slot) =>
        slot && typeof slot === "object" && String(slot.key ?? "").trim() === "thu_kho"
          ? lockedSlot
          : slot,
      )
    : [lockedSlot, ...otherSlots];
  return {
    ...signatureBlock,
    slots: thuKhoFirst,
  };
}

async function resolvePxkSignatureImages(context) {
  const images = {};
  const storekeeperUserId = Number(context?.storekeeperUserId);
  if (Number.isInteger(storekeeperUserId) && storekeeperUserId > 0) {
    const dataUrl = await loadUserSignatureDataUrl(storekeeperUserId);
    if (dataUrl) images.thu_kho = dataUrl;
  }
  const recipientUserId = Number(context?.recipientUserId);
  if (Number.isInteger(recipientUserId) && recipientUserId > 0) {
    const dataUrl = await loadUserSignatureDataUrl(recipientUserId);
    if (dataUrl) images.nguoi_nhan = dataUrl;
  }
  return images;
}

export {
  resolvePxkStorekeeperFill,
  attachPxkStorekeeperFill,
  materializePxkThuKhoSignatureBlock,
  resolvePxkSignatureImages,
  LTTP_ISSUE_SLIP_SIGNATURE_IMAGE_LAYOUT as PXK_SIGNATURE_IMAGE_LAYOUT,
};
