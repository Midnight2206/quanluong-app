import assert from "node:assert/strict";
import test from "node:test";
import {
  canViewLttpPartnerPrice,
  omitPartnerPriceFields,
  resolveItemManagePartnerPriceWrite,
  resolvePartnerPriceWrite,
} from "./lttp-partner-price-access.js";

test("level-1 admin and superadmin can view partner price", () => {
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 0 } }),
    true,
  );
  assert.equal(canViewLttpPartnerPrice({ type: { name: "superadmin" } }), true);
});

test("non-admin and deeper units cannot view partner price", () => {
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "user" }, unit: { depth: 0 } }),
    false,
  );
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 1 } }),
    false,
  );
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "nvql" }, unit: { depth: 1 } }),
    false,
  );
  assert.equal(canViewLttpPartnerPrice(null), false);
});

test("admin with null or missing unit depth cannot view partner price", () => {
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: null } }),
    false,
  );
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "admin" }, unit: {} }),
    false,
  );
  assert.equal(canViewLttpPartnerPrice({ type: { name: "admin" } }), false);
  assert.equal(
    canViewLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: "0" } }),
    true,
  );
});

test("omitPartnerPriceFields strips partnerUnitPrice from nested payloads", () => {
  const cleaned = omitPartnerPriceFields({
    current: { unitPrice: 10, tgsxPrice: 8, partnerUnitPrice: 12 },
    history: [{ unitPrice: 10, tgsxPrice: 8, partnerUnitPrice: 12 }],
    items: [{ unitPrice: 10, partnerUnitPrice: 12 }],
  });
  assert.equal(cleaned.current.partnerUnitPrice, undefined);
  assert.equal(cleaned.current.unitPrice, 10);
  assert.equal(cleaned.history[0].partnerUnitPrice, undefined);
  assert.equal(cleaned.items[0].partnerUnitPrice, undefined);
});

test("unauthorized partner write is rejected; omitted partner keeps previous", () => {
  assert.throws(
    () => resolvePartnerPriceWrite({ requested: 15, previous: 12, allowed: false }),
    /giá đối tác/i,
  );
  assert.equal(
    resolvePartnerPriceWrite({ requested: undefined, previous: 12, allowed: false }),
    12,
  );
  assert.equal(
    resolvePartnerPriceWrite({ requested: 15, previous: 12, allowed: true }),
    15,
  );
  assert.equal(
    resolvePartnerPriceWrite({ requested: null, previous: 12, allowed: true }),
    null,
  );
});

test("blank item-manage partner field keeps the existing partner price", () => {
  assert.equal(
    resolveItemManagePartnerPriceWrite({ requested: null, previous: 16500, allowed: true }),
    16500,
  );
  assert.equal(
    resolveItemManagePartnerPriceWrite({ requested: "", previous: 16500, allowed: true }),
    16500,
  );
  assert.equal(
    resolveItemManagePartnerPriceWrite({ requested: undefined, previous: 16500, allowed: true }),
    16500,
  );
  assert.equal(
    resolveItemManagePartnerPriceWrite({ requested: 17000, previous: 16500, allowed: true }),
    17000,
  );
  assert.equal(
    resolveItemManagePartnerPriceWrite({ requested: null, previous: null, allowed: true }),
    null,
  );
});
