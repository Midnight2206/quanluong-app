import assert from "node:assert/strict";
import test from "node:test";
import { slipNotificationAction } from "./slipNotificationOpen.js";

test("created and updated slips open PDF by slipId", () => {
  assert.deepEqual(
    slipNotificationAction({
      type: "slip.created",
      href: "/lttp-nhap-xuat?tab=lich-su&date=2026-12-01&slipId=42",
    }),
    { kind: "pdf", slipId: 42 },
  );
  assert.deepEqual(
    slipNotificationAction({
      type: "slip.updated",
      href: "/lttp-nhap-xuat?tab=lich-su&date=2026-12-02&slipId=7",
    }),
    { kind: "pdf", slipId: 7 },
  );
});

test("deleted slip does not open PDF", () => {
  assert.equal(
    slipNotificationAction({
      type: "slip.deleted",
      href: "/thong-bao?slipDeleted=1&slipId=9",
    }).kind,
    "deleted",
  );
});
