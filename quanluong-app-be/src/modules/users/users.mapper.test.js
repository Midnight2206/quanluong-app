import assert from "node:assert/strict";
import test from "node:test";
import { mapUser } from "./users.mapper.js";

test("mapUser returns full Profile fields and does not map missing rank", () => {
  const mapped = mapUser({
    id: 9,
    username: "an",
    email: "an@example.com",
    isActive: true,
    profile: {
      id: 3,
      fullName: "Nguyễn Văn An",
      rankFull: "Thiếu tá",
      rankAbbr: "Th/tá",
      department: "Quân nhu",
      donViCapTren: "Sư đoàn",
      donVi: "Tiểu đoàn",
      phoneNumber: "0900000000",
      signatureUrl: "/media/signatures/x.png",
    },
  });
  assert.equal(mapped.profile.fullName, "Nguyễn Văn An");
  assert.equal(mapped.profile.rankFull, "Thiếu tá");
  assert.equal(mapped.profile.rankAbbr, "Th/tá");
  assert.equal(mapped.profile.department, "Quân nhu");
  assert.equal(mapped.profile.donViCapTren, "Sư đoàn");
  assert.equal(mapped.profile.donVi, "Tiểu đoàn");
  assert.equal(mapped.profile.signatureUrl, "/media/signatures/x.png");
  assert.equal(mapped.profile.rank, undefined);
});
