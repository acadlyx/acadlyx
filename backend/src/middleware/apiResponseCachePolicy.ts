import type { Application, RequestHandler } from "express";

export const API_NO_STORE_CACHE_CONTROL =
  "private, no-store, no-cache, must-revalidate, proxy-revalidate";

/**
 * API payloads are identity- and tenant-specific. Never allow browsers or
 * intermediary caches to turn a conditional GET into an empty 304 response.
 * The app-level data cache remains available for explicitly cacheable public
 * reads; this policy only controls HTTP/browser caching.
 */
export function applyApiResponseCachePolicy(
  app: Application,
  apiPrefix: string,
): void {
  app.set("etag", false);

  const middleware: RequestHandler = (req, res, next) => {
    if (req.path === apiPrefix || req.path.startsWith(`${apiPrefix}/`)) {
      res.setHeader("Cache-Control", API_NO_STORE_CACHE_CONTROL);
      res.setHeader("Pragma", "no-cache");
      res.setHeader("Expires", "0");
      res.vary("Authorization");
    }

    next();
  };

  app.use(middleware);
}
