import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { mapCurrentUser } from "./auth.mapper.js";
import { meProfilePatchSchema } from "./auth.validator.js";

test("meProfilePatchSchema accepts donViCapTren and donVi", () => {
  assert.deepEqual(
    meProfilePatchSchema.parse({
      donViCapTren: "Sư đoàn 372",
      donVi: "Tiểu đoàn 1",
    }),
    {
      donViCapTren: "Sư đoàn 372",
      donVi: "Tiểu đoàn 1",
    },
  );
});

test("mapCurrentUser returns donViCapTren and donVi on profile", () => {
  const mapped = mapCurrentUser({
    id: 1,
    username: "demo",
    email: "demo@example.com",
    isActive: true,
    emailVerifiedAt: new Date("2026-08-26T00:00:00.000Z"),
    googleDriveFolderId: null,
    registrationStatus: "APPROVED",
    jobTitle: null,
    type: null,
    unit: null,
    assignedUnit: null,
    permissions: [],
    profile: {
      id: 10,
      fullName: "Demo User",
      birthday: null,
      avatarUrl: null,
      description: null,
      jobTitle: null,
      rankFull: null,
      rankAbbr: null,
      department: null,
      phoneNumber: null,
      address: null,
      donViCapTren: "Sư đoàn 372",
      donVi: "Tiểu đoàn 1",
    },
  });

  assert.equal(mapped.profile.donViCapTren, "Sư đoàn 372");
  assert.equal(mapped.profile.donVi, "Tiểu đoàn 1");
});

test("meProfilePatchSchema accepts rankFull, rankAbbr, department", () => {
  assert.deepEqual(
    meProfilePatchSchema.parse({
      rankFull: "Trung tá",
      rankAbbr: "Tr.tá",
      department: "Phòng Tham mưu",
    }),
    {
      rankFull: "Trung tá",
      rankAbbr: "Tr.tá",
      department: "Phòng Tham mưu",
    },
  );
});

test("meProfilePatchSchema rejects rankAbbr over 32 chars", () => {
  assert.throws(
    () => meProfilePatchSchema.parse({ rankAbbr: "x".repeat(33) }),
  );
});

test("mapCurrentUser maps rankFull, rankAbbr, department on profile", () => {
  const mapped = mapCurrentUser({
    id: 2,
    username: "u2",
    email: "u2@example.com",
    isActive: true,
    emailVerifiedAt: null,
    googleDriveFolderId: null,
    registrationStatus: "APPROVED",
    jobTitle: null,
    type: null,
    unit: null,
    assignedUnit: null,
    permissions: [],
    profile: {
      id: 20,
      fullName: "User 2",
      birthday: null,
      avatarUrl: null,
      description: null,
      jobTitle: null,
      rankFull: "Trung tá",
      rankAbbr: "Tr.tá",
      department: "Phòng Tham mưu",
      phoneNumber: null,
      address: null,
      donViCapTren: null,
      donVi: null,
    },
  });

  assert.equal(mapped.profile.rankFull, "Trung tá");
  assert.equal(mapped.profile.rankAbbr, "Tr.tá");
  assert.equal(mapped.profile.department, "Phòng Tham mưu");
});

function currentUserFixture(extra) {
  return {
    id: 3,
    username: "sa",
    email: "sa@example.com",
    isActive: true,
    emailVerifiedAt: null,
    googleDriveFolderId: null,
    registrationStatus: "APPROVED",
    jobTitle: null,
    type: { id: 1, name: "user", description: null },
    unit: null,
    assignedUnit: null,
    permissions: [],
    profile: null,
    ...extra,
  };
}

test("mapCurrentUser returns unit.depth 0 and 1", () => {
  const level1 = mapCurrentUser(
    currentUserFixture({
      unit: { id: 10, name: "Kho 1", description: null, depth: 0 },
    }),
  );
  assert.equal(level1.unit.depth, 0);
  assert.equal(typeof level1.unit.depth, "number");

  const level2 = mapCurrentUser(
    currentUserFixture({
      unit: { id: 11, name: "Tiểu đoàn 1", description: null, depth: 1 },
    }),
  );
  assert.equal(level2.unit.depth, 1);
});

test("mapCurrentUser exposes zaloLinked and omits zaloUserId", () => {
  const linked = mapCurrentUser(currentUserFixture({ zaloUserId: "z-9" }));
  assert.equal(linked.zaloLinked, true);
  assert.equal(Object.hasOwn(linked, "zaloUserId"), false);

  const open = mapCurrentUser(currentUserFixture({ zaloUserId: null }));
  assert.equal(open.zaloLinked, false);
  assert.equal(Object.hasOwn(open, "zaloUserId"), false);
});

test("updateOwnProfile drops phoneNumber when the saved type is superadmin", () => {
  const src = readFileSync(new URL("./me-profile.service.js", import.meta.url), "utf8");
  assert.match(src, /user\.type\?\.name === "superadmin"/);
  assert.match(src, /delete data\.phoneNumber/);
});
