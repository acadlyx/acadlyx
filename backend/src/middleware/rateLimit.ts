import { createHash } from "node:crypto";
import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const fifteenMinutes = 15 * 60 * 1000;

const common = {
  windowMs: fifteenMinutes,
  standardHeaders: "draft-8" as const,
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      message: "Too many requests. Please try again later.",
    },
  },
};

/**
 * Derive a privacy-preserving identity key. A plain hash keeps the raw
 * email, employee ID, roll number or MFA challenge out of rate-limit keys.
 */
function identityDigest(value: unknown): string {
  const normalized =
    typeof value === "string"
      ? value.normalize("NFKC").trim().toLowerCase()
      : "";

  return createHash("sha256")
    .update(normalized || "__missing_identity__")
    .digest("hex");
}

/**
 * Login attempts are isolated by both source IP and account identifier.
 * This prevents failed attempts by one person from locking every user
 * behind a shared campus/office NAT address.
 */
export function identityRateLimitKey(
  req: Request,
  identity: unknown,
): string {
  const ip = ipKeyGenerator(req.ip || "unknown");
  return `${ip}:${identityDigest(identity)}`;
}

/**
 * A broad IP ceiling still protects the endpoint from high-volume abuse,
 * while the identity limiter below handles account-level guessing.
 */
export const loginIpRateLimit = rateLimit({
  ...common,
  max: 120,
  skipSuccessfulRequests: true,
});

/** Ten failed attempts per account + source IP in the configured window. */
export const loginRateLimit = rateLimit({
  ...common,
  max: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip || "unknown")}:${identityDigest(req.body?.identifier)}`,
});

/** MFA attempts are isolated by challenge rather than shared across users. */
export const mfaRateLimit = rateLimit({
  ...common,
  max: 5,
  skipSuccessfulRequests: true,
  keyGenerator: (req) =>
    `${ipKeyGenerator(req.ip || "unknown")}:${identityDigest(req.body?.challengeToken)}`,
});

/** Limits refresh-token probing and accidental retry loops. */
export const tokenRateLimit = rateLimit({
  ...common,
  max: 60,
});

/** Sensitive authenticated password changes are intentionally stricter than ordinary API traffic. */
export const passwordChangeRateLimit = rateLimit({
  ...common,
  max: 5,
  skipSuccessfulRequests: true,
});
