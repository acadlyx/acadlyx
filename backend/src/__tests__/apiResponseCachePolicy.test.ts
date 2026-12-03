import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import type { AddressInfo } from "node:net";

import { applyApiResponseCachePolicy } from "../middleware/apiResponseCachePolicy";

test("API responses ignore stale conditional headers and are never browser-cached", async () => {
  const app = express();
  applyApiResponseCachePolicy(app, "/api/v1");
  app.get("/api/v1/auth/me", (_req, res) => {
    res.status(200).json({
      success: true,
      data: { id: "user-a", roles: ["FACULTY"] },
    });
  });

  const server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));

  try {
    const address = server.address() as AddressInfo;
    const response = await fetch(`http://127.0.0.1:${address.port}/api/v1/auth/me`, {
      headers: {
        "If-None-Match": 'W/"stale-response-from-a-previous-session"',
      },
    });

    assert.equal(response.status, 200);
    assert.equal(response.headers.get("etag"), null);
    assert.equal(
      response.headers.get("cache-control"),
      "private, no-store, no-cache, must-revalidate, proxy-revalidate",
    );
    assert.equal(response.headers.get("pragma"), "no-cache");
    assert.equal(response.headers.get("expires"), "0");
    assert.match(response.headers.get("vary") ?? "", /Authorization/i);
    assert.deepEqual(await response.json(), {
      success: true,
      data: { id: "user-a", roles: ["FACULTY"] },
    });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});
