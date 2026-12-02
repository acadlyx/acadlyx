import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyResendWebhookSignature, verifyTwilioWebhookSignature } from "../services/communications.webhook";

test("accepts a valid Resend/Svix v1 signature", () => {
  const now = 1_800_000_000_000;
  const id = "msg_123";
  const timestamp = String(Math.floor(now / 1000));
  const rawBody = JSON.stringify({ type: "email.delivered", data: { email_id: "email_123" } });
  const secretBytes = Buffer.from("resend-webhook-secret");
  const secret = "whsec_" + secretBytes.toString("base64");
  const signature = createHmac("sha256", secretBytes)
    .update(id + "." + timestamp + "." + rawBody)
    .digest("base64");
  assert.equal(verifyResendWebhookSignature({
    secret, id, timestamp, signature: "v1," + signature, rawBody, now,
  }), true);
});

test("rejects tampered and stale Resend webhook signatures", () => {
  const now = 1_800_000_000_000;
  const timestamp = String(Math.floor(now / 1000) - 600);
  const rawBody = "{}";
  const secretBytes = Buffer.from("secret");
  const secret = "whsec_" + secretBytes.toString("base64");
  const signature = createHmac("sha256", secretBytes)
    .update("event_1." + timestamp + "." + rawBody)
    .digest("base64");
  assert.equal(verifyResendWebhookSignature({
    secret, id: "event_1", timestamp, signature: "v1," + signature, rawBody, now,
  }), false);
  assert.equal(verifyResendWebhookSignature({
    secret, id: "event_1", timestamp: String(Math.floor(now / 1000)),
    signature: "v1,invalid", rawBody, now,
  }), false);
});

test("validates Twilio's canonical URL and sorted form parameters", () => {
  const authToken = "twilio-auth-token";
  const url = "https://api.example.edu/api/v1/communications/webhooks/twilio";
  const params = { MessageStatus: "delivered", MessageSid: "SM123", To: "+15555550123" };
  const suffix = Object.keys(params).sort().map((key) => key + params[key as keyof typeof params]).join("");
  const signature = createHmac("sha1", authToken).update(url + suffix).digest("base64");
  assert.equal(verifyTwilioWebhookSignature({ authToken, url, params, signature }), true);
  assert.equal(verifyTwilioWebhookSignature({ authToken, url: url + "?unexpected=1", params, signature }), false);
});
