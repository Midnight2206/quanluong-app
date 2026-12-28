import assert from "node:assert/strict";
import test from "node:test";

process.env.DATABASE_URL ||= "mysql://test:test@localhost/test";
process.env.JWT_ACCESS_SECRET ||= "test-jwt-secret";
process.env.SESSION_SECRET ||= "test-session-secret";

const { assertMayAssignNvql } = await import("./nvql-assign.js");

test("level-1 admin may assign NVQL only when depth is integer 0 or string 0", () => {
  assert.doesNotThrow(() =>
    assertMayAssignNvql("nvql", { typeName: "admin", unitDepth: 0 }, { mode: "subtree" }),
  );
  assert.doesNotThrow(() =>
    assertMayAssignNvql("nvql", { typeName: "admin", unitDepth: "0" }, { mode: "subtree" }),
  );
});

test("null or missing depth is not treated as level 1", () => {
  assert.throws(
    () => assertMayAssignNvql("nvql", { typeName: "admin", unitDepth: null }, { mode: "subtree" }),
    /cấp 1/,
  );
  assert.throws(
    () => assertMayAssignNvql("nvql", { typeName: "admin" }, { mode: "subtree" }),
    /cấp 1/,
  );
  assert.throws(
    () => assertMayAssignNvql("nvql", { typeName: "admin", unitDepth: undefined }, { mode: "subtree" }),
    /cấp 1/,
  );
});

test("admin depth 1 cannot assign NVQL; superadmin can", () => {
  assert.throws(
    () => assertMayAssignNvql("nvql", { typeName: "admin", unitDepth: 1 }, { mode: "subtree" }),
    /cấp 1/,
  );
  assert.doesNotThrow(() =>
    assertMayAssignNvql("nvql", { typeName: "superadmin", unitDepth: null }, { mode: "all" }),
  );
});
