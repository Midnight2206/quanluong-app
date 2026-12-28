import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  LTTP_SUB_ROUTE_ACCESS_KEY,
  formatLttpDashboardTabLabel,
  listVisibleLttpDashboardSubtabs,
  placeFixedDropdown,
  resolveLttpDashboardSubtabId,
} from "./lttpDashboardSubtabs.js";

const here = dirname(fileURLToPath(import.meta.url));

const level1Admin = { type: { name: "admin" }, unit: { depth: 0 } };
const level2Admin = { type: { name: "admin" }, unit: { depth: 1 } };

test("visible LTTP subtabs keep panel permission rules and hide forbidden route keys", () => {
  const all = listVisibleLttpDashboardSubtabs({
    user: level1Admin,
    canManageLttpGroups: true,
    canCRead: true,
    canPRead: true,
    canPWrite: true,
    routeAccessByKey: {},
  });
  assert.deepEqual(
    all.map((t) => t.id),
    ["food-groups", "commodities", "suppliers", "import"],
  );
  assert.deepEqual(
    all.map((t) => t.label),
    ["Nhóm thực phẩm", "Mặt hàng", "Đối tác", "Nhập Excel"],
  );

  const noImport = listVisibleLttpDashboardSubtabs({
    user: level2Admin,
    canManageLttpGroups: true,
    canCRead: true,
    canPRead: true,
    canPWrite: true,
    routeAccessByKey: {},
  });
  assert.equal(noImport.some((t) => t.id === "import"), false);

  const forbiddenSuppliers = listVisibleLttpDashboardSubtabs({
    user: level1Admin,
    canManageLttpGroups: false,
    canCRead: true,
    canPRead: true,
    canPWrite: false,
    routeAccessByKey: { "dashboard-lttp-suppliers": "forbidden" },
  });
  assert.deepEqual(
    forbiddenSuppliers.map((t) => t.id),
    ["commodities"],
  );
});

test("main tab label includes the active LTTP subtab or item detail", () => {
  assert.equal(resolveLttpDashboardSubtabId("/dashboard/units"), null);
  assert.equal(resolveLttpDashboardSubtabId("/dashboard/lttp"), null);
  assert.equal(resolveLttpDashboardSubtabId("/dashboard/lttp/commodities"), "commodities");
  assert.equal(resolveLttpDashboardSubtabId("/dashboard/lttp/import"), "import");
  assert.equal(resolveLttpDashboardSubtabId("/dashboard/lttp/42"), "commodities");
  assert.equal(formatLttpDashboardTabLabel("/dashboard/units"), "Bảng giá LTTP");
  assert.equal(formatLttpDashboardTabLabel("/dashboard/lttp/commodities"), "Bảng giá LTTP/Mặt hàng");
  assert.equal(formatLttpDashboardTabLabel("/dashboard/lttp/import"), "Bảng giá LTTP/Nhập Excel");
  assert.equal(formatLttpDashboardTabLabel("/dashboard/lttp/food-groups"), "Bảng giá LTTP/Nhóm thực phẩm");
  assert.equal(formatLttpDashboardTabLabel("/dashboard/lttp/suppliers"), "Bảng giá LTTP/Đối tác");
  assert.equal(formatLttpDashboardTabLabel("/dashboard/lttp/42"), "Bảng giá LTTP/Mặt hàng");
});

test("fixed dropdown stays in the viewport and below the trigger when space allows", () => {
  const below = placeFixedDropdown({
    triggerRect: { top: 80, bottom: 112, left: 40, right: 180, width: 140 },
    menuWidth: 160,
    menuHeight: 140,
    viewportWidth: 390,
    viewportHeight: 740,
  });
  assert.equal(below.top, 116);
  assert.equal(below.left, 40);

  const flipped = placeFixedDropdown({
    triggerRect: { top: 680, bottom: 712, left: 300, right: 380, width: 80 },
    menuWidth: 160,
    menuHeight: 140,
    viewportWidth: 390,
    viewportHeight: 740,
  });
  assert.ok(flipped.top + 140 <= 740);
  assert.ok(flipped.left >= 8);
  assert.ok(flipped.left + 160 <= 390 - 8);
});

test("dropdown route keys stay aligned with the dashboard LTTP registry", () => {
  const registry = readFileSync(
    join(here, "../../features/route-access/routeAccessRegistry.js"),
    "utf8",
  );
  for (const [sub, key] of Object.entries(LTTP_SUB_ROUTE_ACCESS_KEY)) {
    assert.match(registry, new RegExp(`"?${sub}"?: "${key}"`));
  }
});

test("Dashboard LTTP inner strip and unit helper text are removed", () => {
  const panel = readFileSync(join(here, "admin/AdminLttpPanel.jsx"), "utf8");
  const layout = readFileSync(join(here, "DashboardLayout.jsx"), "utf8");
  assert.doesNotMatch(panel, /Đơn vị LTTP:/);
  assert.doesNotMatch(panel, /chọn đơn vị trên thanh/);
  assert.match(panel, /Chưa có đơn vị làm việc/);
  assert.doesNotMatch(panel, /Mục bảng giá LTTP/);
  assert.doesNotMatch(panel, /ScrollableHorizontalStrip/);
  assert.match(layout, /DashboardLttpTabMenu/);
  assert.match(panel, /listVisibleLttpDashboardSubtabs/);
  const menu = readFileSync(join(here, "DashboardLttpTabMenu.jsx"), "utf8");
  assert.match(menu, /createPortal/);
  assert.match(menu, /position|fixed/);
  assert.match(menu, /Escape/);
  assert.match(menu, /event\.key === "Tab"/);
  assert.match(menu, /ChevronDown/);
  assert.match(menu, /role="presentation"/);
});
