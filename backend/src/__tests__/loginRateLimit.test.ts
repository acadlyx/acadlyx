import test from "node:test";
import assert from "node:assert/strict";
import type { Request } from "express";

import { identityRateLimitKey } from "../middleware/rateLimit";

function requestFrom(ip: string): Request {
  return { ip } as Request;
}

test("login rate-limit identity is case-insensitive and whitespace-normalized", () => {
  const request = requestFrom("203.0.113.10");

  assert.equal(
    identityRateLimitKey(request, "  PERSON@EXAMPLE.COM "),
    identityRateLimitKey(request, "person@example.com"),
  );
});

test("different accounts behind one shared IP receive independent login buckets", () => {
  const request = requestFrom("203.0.113.10");

  assert.notEqual(
    identityRateLimitKey(request, "faculty-001"),
    identityRateLimitKey(request, "accounts-002"),
  );
});

test("the same account from different IP addresses receives independent buckets", () => {
  assert.notEqual(
    identityRateLimitKey(requestFrom("203.0.113.10"), "faculty-001"),
    identityRateLimitKey(requestFrom("203.0.113.11"), "faculty-001"),
  );
});

test("rate-limit keys do not contain the submitted identifier", () => {
  const key = identityRateLimitKey(
    requestFrom("203.0.113.10"),
    "private.user@example.com",
  );

  assert.equal(key.includes("private.user@example.com"), false);
});
