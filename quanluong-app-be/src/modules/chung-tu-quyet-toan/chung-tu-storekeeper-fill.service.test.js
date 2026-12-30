import assert from "node:assert/strict";
import { mock, test } from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";

mock.module("../../infra/database/prisma/prisma.client.js", {
  namedExports: { prisma: {} },
});
mock.module("../auth/signature.service.js", {
  namedExports: {
    loadUserSignatureDataUrl: async () => null,
  },
});
mock.module("../../shared/users/storekeeper-term.service.js", {
  namedExports: {
    resolveStorekeeperForUnitAtDate: async () => ({
      assigned: true,
      userId: 7,
      name: "Kho A",
      signatureName: "Th/tá Kho A",
    }),
  },
});

const { materializePxkThuKhoSignatureBlock, resolvePxkStorekeeperFill } = await import(
  "./chung-tu-storekeeper-fill.service.js"
);

test("PXK thu_kho uses monthly storekeeper Profile name when assigned", async () => {
  const fill = await resolvePxkStorekeeperFill({
    unitId: 10,
    asOfDate: "2026-06-15",
    fallbackName: "Tên tĩnh",
  });
  assert.equal(fill.storekeeperAssigned, true);
  assert.equal(fill.thuKho, "Th/tá Kho A");
  const block = materializePxkThuKhoSignatureBlock(
    { slots: [{ key: "thu_kho", source: "static", static_name: "Tên tĩnh", locked: true }] },
    fill,
  );
  assert.equal(block.slots.find((s) => s.key === "thu_kho")?.static_name, "Th/tá Kho A");
});
