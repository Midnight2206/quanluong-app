import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const bell = readFileSync(new URL("./components/NotificationBell.jsx", import.meta.url), "utf8");
const page = readFileSync(
  new URL("../../pages/notifications/NotificationsPage.jsx", import.meta.url),
  "utf8",
);
const row = readFileSync(new URL("./components/NotificationRow.jsx", import.meta.url), "utf8");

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
