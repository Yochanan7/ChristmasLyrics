import test from "node:test";
import assert from "node:assert/strict";
import {
  createAdminToken,
  verifyAdminCode,
  verifyAdminToken,
} from "../netlify/functions/_lib/auth.ts";

test("verifies admin passcode against server env variable", () => {
  process.env.ADMIN_CODE = "test-passcode-123";
  process.env.ADMIN_SESSION_SECRET = "test-secret-12345";

  assert.deepEqual(verifyAdminCode("test-passcode-123"), {
    ok: true,
    configured: true,
  });
  assert.deepEqual(verifyAdminCode("wrongpass"), {
    ok: false,
    configured: true,
  });
});

test("creates and verifies signed admin session tokens and rejects tampering", () => {
  process.env.ADMIN_CODE = "test-passcode-123";
  process.env.ADMIN_SESSION_SECRET = "test-secret-12345";

  const { token, expiresAt } = createAdminToken();
  assert.ok(expiresAt > Date.now());
  assert.equal(verifyAdminToken(token), true);

  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifyAdminToken(tampered), false);
  assert.equal(verifyAdminToken(null), false);
});
