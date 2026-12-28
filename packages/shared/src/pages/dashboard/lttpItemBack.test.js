import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  LTTP_ITEM_BACK_FALLBACK,
  resolveLttpItemBack,
} from "./lttpItemBack.js";

const here = dirname(fileURLToPath(import.meta.url));

test("direct open without in-app history falls back to newtable", () => {
  assert.equal(LTTP_ITEM_BACK_FALLBACK, "/dashboard/lttp/newtable");
  assert.deepEqual(
    resolveLttpItemBack({
      historyLength: 1,
      referrer: "",
      currentOrigin: "https://quanluong.example",
    }),
    { action: "fallback", href: "/dashboard/lttp/newtable" },
  );
  assert.deepEqual(
    resolveLttpItemBack({
      historyLength: 4,
      referrer: "https://google.com/search",
      currentOrigin: "https://quanluong.example",
    }),
    { action: "fallback", href: "/dashboard/lttp/newtable" },
  );
});

test("in-app history uses back so newtable, commodities, or thong-bao can return", () => {
  assert.deepEqual(
    resolveLttpItemBack({
      historyLength: 3,
      referrer: "https://quanluong.example/dashboard/lttp/newtable",
      currentOrigin: "https://quanluong.example",
    }),
    { action: "back" },
  );
  assert.deepEqual(
    resolveLttpItemBack({
      historyLength: 2,
      referrer: "",
      currentOrigin: "https://quanluong.example",
    }),
    { action: "back" },
  );
});

test("item detail page renders a Quay lại control above the form", () => {
  const detail = readFileSync(join(here, "admin/LttpItemManagePanel.jsx"), "utf8");
  assert.match(detail, /Quay lại/);
  assert.match(detail, /resolveLttpItemBack/);
  const backAt = detail.indexOf("Quay lại");
  const attrsAt = detail.indexOf("Thuộc tính");
  assert.ok(backAt >= 0 && attrsAt > backAt, "back button must sit above item attributes");
});
