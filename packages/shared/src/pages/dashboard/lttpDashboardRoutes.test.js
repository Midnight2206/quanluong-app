import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  DASHBOARD_LTTP_SUB_PATHS,
  LTTP_REMOVED_SUB_PATHS,
  getLttpItemPageMeta,
  isLttpCommodityIdParam,
  lttpCommodityHref,
  resolveLttpDashboardRedirect,
} from "./lttpDashboardRoutes.js";
import { canSeeLttpPartnerPrice } from "./admin/lttpNewtableFilters.js";

const here = dirname(fileURLToPath(import.meta.url));

test("numeric commodity id is not treated as a static LTTP tab", () => {
  assert.equal(isLttpCommodityIdParam("42"), true);
  assert.equal(isLttpCommodityIdParam("newtable"), false);
  assert.equal(isLttpCommodityIdParam("commodities"), false);
  assert.equal(isLttpCommodityIdParam("items"), false);
  assert.equal(DASHBOARD_LTTP_SUB_PATHS.includes("commodities"), true);
  assert.equal(DASHBOARD_LTTP_SUB_PATHS.includes("newtable"), false);
  assert.equal(DASHBOARD_LTTP_SUB_PATHS.includes("42"), false);
  for (const removed of LTTP_REMOVED_SUB_PATHS) {
    assert.equal(DASHBOARD_LTTP_SUB_PATHS.includes(removed), false);
  }
});

test("legacy items notification URL redirects to /dashboard/lttp/:id", () => {
  assert.equal(
    resolveLttpDashboardRedirect({ sub: "items", commodityId: "17" }),
    "/dashboard/lttp/17",
  );
  assert.equal(resolveLttpDashboardRedirect({ sub: "items" }), "/dashboard/lttp/commodities");
  assert.equal(resolveLttpDashboardRedirect({ sub: "tables" }), "/dashboard/lttp/commodities");
  assert.equal(resolveLttpDashboardRedirect({ sub: "effective" }), "/dashboard/lttp/commodities");
  assert.equal(resolveLttpDashboardRedirect({ sub: "newtable" }), "/dashboard/lttp/commodities");
  assert.equal(resolveLttpDashboardRedirect({ sub: "commodities" }), null);
  assert.equal(lttpCommodityHref(9), "/dashboard/lttp/9");
  assert.equal(getLttpItemPageMeta("9").title.includes("9"), true);
});

test("partner price stays limited to level-1 admin and superadmin", () => {
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "superadmin" } }), true);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 0 } }), true);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: 1 } }), false);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "admin" }, unit: { depth: null } }), false);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "user" }, unit: { depth: 0 } }), false);
  assert.equal(canSeeLttpPartnerPrice({ type: { name: "nvql" }, unit: { depth: 1 } }), false);
});

test("LTTP nav drops the three removed tabs and item names link to detail", () => {
  const panel = readFileSync(join(here, "admin/AdminLttpPanel.jsx"), "utf8");
  const tabs = readFileSync(join(here, "DashboardTabPages.jsx"), "utf8");
  const detail = readFileSync(join(here, "admin/LttpItemManagePanel.jsx"), "utf8");
  assert.doesNotMatch(panel, /label: "Quản lý mặt hàng"/);
  assert.doesNotMatch(panel, /label: "Lịch sử bảng giá"/);
  assert.doesNotMatch(panel, /label: "Giá theo ngày"/);
  assert.doesNotMatch(panel, /label: "Cập nhật bảng giá"/);
  assert.doesNotMatch(panel, /id: "newtable"/);
  assert.doesNotMatch(panel, /LttpWarehouseBuyerCard/);
  assert.doesNotMatch(panel, /LttpAiAutoAcceptCard/);
  assert.match(panel, /LttpCommodityNameLink|LttpNewtableView/);
  assert.match(panel, /listVisibleLttpDashboardSubtabs/);
  assert.match(panel, /sub === "commodities"/);
  assert.match(panel, /LttpNewtableView/);
  assert.match(panel, /sub === "commodities" && canPRead/);
  assert.match(tabs, /isLttpCommodityIdParam/);
  assert.match(tabs, /resolveLttpDashboardRedirect/);
  assert.match(detail, /canSeeLttpPartnerPrice/);
  assert.match(detail, /Giá đối tác/);
  assert.match(detail, /Tỷ lệ quy đổi|Tỉ lệ QĐ/);
});
