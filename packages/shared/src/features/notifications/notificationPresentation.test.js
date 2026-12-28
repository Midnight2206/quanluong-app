import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  NOTIFICATION_GROUPS,
  filterNotificationsByGroup,
  presentNotification,
} from "./notificationPresentation.js";

const constantsSrc = readFileSync(
  new URL(
    "../../../../../quanluong-app-be/src/modules/notifications/notifications.constants.js",
    import.meta.url,
  ),
  "utf8",
);

function backendTypes() {
  const block = constantsSrc.match(/NOTIFICATION_TYPES = Object\.freeze\(\{([\s\S]*?)\}\);/);
  assert.ok(block, "NOTIFICATION_TYPES missing");
  return [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

test("maps every backend notification type", () => {
  const types = backendTypes();
  assert.ok(types.length >= 8);
  for (const type of types) {
    const view = presentNotification(type);
    assert.equal(view.known, true, type);
    assert.ok(view.label);
    assert.ok(view.icon);
    assert.ok(view.groupId);
    assert.notEqual(view.groupId, "other");
  }
});

test("unknown type uses compact fallback", () => {
  const view = presentNotification("legacy.custom");
  assert.equal(view.known, false);
  assert.equal(view.groupId, "other");
  assert.equal(view.label, "Khác");
  assert.equal(view.icon, "Bell");
});

test("group filters keep matching items", () => {
  const items = [
    { id: 1, type: "slip.pending" },
    { id: 2, type: "stock.low" },
    { id: 3, type: "price.changed" },
    { id: 4, type: "broadcast" },
    { id: 5, type: "mystery" },
  ];
  assert.deepEqual(
    filterNotificationsByGroup(items, "all").map((row) => row.id),
    [1, 2, 3, 4, 5],
  );
  assert.deepEqual(
    filterNotificationsByGroup(items, "slips").map((row) => row.id),
    [1],
  );
  assert.deepEqual(
    filterNotificationsByGroup(items, "stock").map((row) => row.id),
    [2],
  );
  assert.deepEqual(
    filterNotificationsByGroup(items, "other").map((row) => row.id),
    [5],
  );
  assert.equal(NOTIFICATION_GROUPS[0].id, "all");
});
