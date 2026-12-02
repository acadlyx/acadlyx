import { createHmac, timingSafeEqual } from "node:crypto";

function constantTimeMatches(expected: string, received: string): boolean {
  const left = Buffer.from(expected);
  const right = Buffer.from(received);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Verify the Svix signature used by Resend's webhook delivery system. */
export function verifyResendWebhookSignature(input: {
  secret: string;
  id: string;
  timestamp: string;
  signature: string;
  rawBody: string;
  now?: number;
}): boolean {
  if (!input.secret || !input.id || !input.timestamp || !input.signature) return false;
  const timestampSeconds = Number(input.timestamp);
  if (!Number.isFinite(timestampSeconds) || !Number.isInteger(timestampSeconds)) return false;
  const nowSeconds = Math.floor((input.now ?? Date.now()) / 1000);
  if (Math.abs(nowSeconds - timestampSeconds) > 300) return false;

  const secretValue = input.secret.startsWith("whsec_") ? input.secret.slice(6) : input.secret;
  let key: Buffer;
  try {
    key = Buffer.from(secretValue, "base64");
  } catch {
    return false;
  }
  if (!key.length) return false;
  const expected = createHmac("sha256", key)
    .update(input.id + "." + input.timestamp + "." + input.rawBody)
    .digest("base64");
  const signatures = input.signature.split(" ").flatMap((entry) => {
    const match = /^v1,([A-Za-z0-9+/=]+)$/.exec(entry.trim());
    return match ? [match[1]] : [];
  });
  return signatures.some((signature) => constantTimeMatches(expected, signature));
}

/** Verify the X-Twilio-Signature header for an application/x-www-form-urlencoded callback. */
export function verifyTwilioWebhookSignature(input: {
  authToken: string;
  url: string;
  params: Record<string, unknown>;
  signature: string;
}): boolean {
  if (!input.authToken || !input.url || !input.signature) return false;
  const canonicalParameters = Object.keys(input.params)
    .sort()
    .map((key) => {
      const raw = input.params[key];
      const values = Array.isArray(raw) ? raw.map(String).sort() : [String(raw ?? "")];
      return values.map((value) => key + value).join("");
    })
    .join("");
  const expected = createHmac("sha1", input.authToken)
    .update(input.url + canonicalParameters)
    .digest("base64");
  return constantTimeMatches(expected, input.signature);
}
