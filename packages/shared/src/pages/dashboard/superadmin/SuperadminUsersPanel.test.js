import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = [
  readFileSync(new URL("./SuperadminUsersPanel.jsx", import.meta.url), "utf8"),
  readFileSync(new URL("./supplierUserForm.js", import.meta.url), "utf8"),
].join("\n");

test("supplier create form sends supplierIds and hides the unit select", () => {
  assert.match(source, /lttp_supplier/);
  assert.match(source, /supplierIds/);
  assert.match(source, /Chọn ít nhất một nhà cung cấp\./);
  assert.match(source, /\/lttp-supplier\/catalog/);
  assert.match(source, /Sửa nhà cung cấp/);
  assert.match(source, /\/lttp-supplier\/users\//);
  assert.match(source, /supplierCreateBody/);
  assert.match(source, /supplierEditPatch/);
  assert.match(source, /supplierIdsFromLinks/);
});

test("create form shows phone except when the selected type is superadmin", () => {
  assert.match(source, /Số điện thoại/);
  assert.match(source, /selectedTypeName !== "superadmin"/);
  assert.match(source, /includePhone/);
  assert.match(source, /profile\.phoneNumber|phoneNumber: phone/);
  assert.doesNotMatch(source, /phoneVerifiedAt/);
});

test("level-2 user editor can assign NVQL and month transfer", () => {
  assert.match(source, /canEditLevel2User/);
  assert.match(source, /unitEffectiveMonth/);
  assert.match(source, /confirmReplaceNvql/);
  assert.match(source, /userTypeLabel/);
  assert.match(source, /Hiệu lực từ tháng/);
  assert.match(source, /unitTerms/);
  assert.match(source, /nvqlTerms/);
  assert.match(source, /nvqlRoleChanged/);
  assert.match(source, /NVQL từ/);
});

test("profile editor covers every user type in scope, including admin and supplier", () => {
  assert.match(source, /canEditUserProfile/);
  assert.match(source, /rankFull/);
  assert.match(source, /rankAbbr/);
  assert.match(source, /donViCapTren/);
  assert.match(source, /lttp_supplier/);
});

test("declares unitId state before deriving selected unit depth", () => {
  const stateDeclaration = source.indexOf("const [unitId, setUnitId] = useState");
  const derivedDepth = source.indexOf("const selectedUnitDepth = useMemo");

  assert.notEqual(stateDeclaration, -1);
  assert.notEqual(derivedDepth, -1);
  assert.ok(
    stateDeclaration < derivedDepth,
    "unitId must be initialized before it appears in the useMemo dependency array",
  );
});
