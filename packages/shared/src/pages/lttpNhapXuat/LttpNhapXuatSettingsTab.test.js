import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const settings = readFileSync(new URL("./LttpNhapXuatSettingsTab.jsx", import.meta.url), "utf8");
const page = readFileSync(new URL("./LttpNhapXuatPage.jsx", import.meta.url), "utf8");
const phieu = readFileSync(new URL("./LttpPhieuXuatTab.jsx", import.meta.url), "utf8");
const panel = readFileSync(
  new URL("../dashboard/admin/AdminLttpPanel.jsx", import.meta.url),
  "utf8",
);

test("Cài đặt tab hosts buyer, AI, recipient address, and print settings", () => {
  assert.match(settings, /LttpWarehouseBuyerCard/);
  assert.match(settings, /LttpAiAutoAcceptCard/);
  assert.match(settings, /LttpRecipientAddressPanel/);
  assert.doesNotMatch(settings, /LttpNguoiNhanSettingsPanel/);
  assert.match(settings, /LttpIssuePrintSettingsCard/);
  assert.match(settings, /LTTP_ISSUE_SLIPS_WRITE|canWrite/);
});

test("settings cards are not duplicated on old tabs", () => {
  assert.doesNotMatch(panel, /LttpWarehouseBuyerCard/);
  assert.doesNotMatch(panel, /LttpAiAutoAcceptCard/);
  assert.doesNotMatch(page, /LttpWarehouseBuyerCard/);
  assert.doesNotMatch(page, /LttpAiAutoAcceptCard/);
  assert.doesNotMatch(phieu, /Cài đặt mẫu in/);
  assert.doesNotMatch(phieu, /Lưu cấu hình mẫu in/);
  assert.match(page, /id: "chu-ky"/);
});
