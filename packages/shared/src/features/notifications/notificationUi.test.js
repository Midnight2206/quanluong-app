import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const bell = readFileSync(new URL("./components/NotificationBell.jsx", import.meta.url), "utf8");
const page = readFileSync(
  new URL("../../pages/notifications/NotificationsPage.jsx", import.meta.url),
  "utf8",
);
const row = readFileSync(new URL("./components/NotificationRow.jsx", import.meta.url), "utf8");
const emptyState = readFileSync(
  new URL("./components/NotificationEmptyState.jsx", import.meta.url),
  "utf8",
);

test("slip created/updated open PDF in the click handler; deleted warns", () => {
  assert.match(bell, /slipNotificationAction/);
  assert.match(page, /slipNotificationAction/);
  assert.match(bell, /openLttpIssueSlipPdfInTab/);
  assert.match(page, /openLttpIssueSlipPdfInTab/);
  assert.match(bell, /Phiếu đã bị xóa/);
  assert.match(page, /Phiếu đã bị xóa/);
  assert.match(bell, /window\.open\("about:blank"/);
  assert.match(page, /window\.open\("about:blank"/);
});

test("bell and page share classified rows", () => {
  assert.match(bell, /NotificationRow/);
  assert.match(page, /NotificationRow/);
  assert.match(page, /NotificationGroupFilters/);
  assert.doesNotMatch(bell, /opacity-70/);
  assert.doesNotMatch(page, /opacity-70/);
});

test("unread rows use stronger primary background", () => {
  assert.match(row, /bg-primary\/30/);
  assert.match(row, /bg-primary\/25/);
  assert.match(row, /text-foreground/);
  assert.doesNotMatch(row, /opacity-70/);
});

test("empty bell stays clickable and shares empty state", () => {
  assert.match(bell, /NotificationEmptyState/);
  assert.match(page, /NotificationEmptyState/);
  assert.match(bell, /aria-label="Thông báo"/);
  assert.doesNotMatch(bell, /disabled=/);
  assert.match(emptyState, /Không có thông báo nào/);
  assert.match(emptyState, /<svg/);
  assert.match(emptyState, /aria-hidden="true"/);
  assert.match(emptyState, /hsl\(var\(--primary\)\)/);
  assert.doesNotMatch(bell, /Chưa có thông báo/);
  assert.doesNotMatch(page, /Chưa có thông báo/);
});
