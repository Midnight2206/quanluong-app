import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const authApi = readFileSync(new URL("../auth/api/authApi.js", import.meta.url), "utf8");
const usersApi = readFileSync(new URL("./api/usersApi.js", import.meta.url), "utf8");

test("profile and signature mutations invalidate users and lttp caches", () => {
  assert.match(authApi, /usePatchMeProfileMutation[\s\S]*qk\.users\.root/);
  assert.match(authApi, /useUploadSignatureMutation[\s\S]*qk\.users\.root/);
  assert.match(authApi, /useDeleteSignatureMutation[\s\S]*qk\.users\.root/);
  assert.match(authApi, /useUploadAvatarMutation[\s\S]*qk\.users\.root/);
  assert.match(authApi, /useDeleteAvatarMutation[\s\S]*qk\.users\.root/);
});

test("patch user refreshes currentUser when editing self", () => {
  assert.match(usersApi, /refreshCurrentUserIfSelf/);
  assert.match(usersApi, /\/auth\/current-user/);
  assert.match(usersApi, /qk\.lttp\.root/);
});
