import { test as base, expect } from "@playwright/test";

/** Browser checks exercise the app without sending test traffic to analytics providers. */
export const test = base.extend<{ analytics: void }>({
  analytics: [async ({ page }, use) => {
    // Safari upgrades localhost assets to HTTPS under this production CSP directive,
    // but next start serves HTTP here. Keep every other directive, including nonces.
    // The request-context header test checks the original production policy.
    await page.route(/^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//, async (route) => {
      if (!route.request().isNavigationRequest()) return route.fallback();
      const response = await route.fetch();
      const headers = response.headers();
      if (headers["content-security-policy"]) headers["content-security-policy"] = headers["content-security-policy"].replace(/(?:^|;\s*)upgrade-insecure-requests(?=;|$)/g, "");
      return route.fulfill({ response, headers });
    });
    // CI has no backend: the build points at a Convex URL nobody serves, and every query answers empty here. A test
    // that needs data registers its own mock after this one, which takes precedence.
    await page.routeWebSocket(/\.convex\.cloud\/.*\/sync/, (ws) => {
      let version = { querySet: 0, identity: 0, ts: "AAAAAAAAAAA=" };
      let timestamp = 0;
      ws.onMessage((raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type !== "ModifyQuerySet") return;
        // Lists answer [], single-row reads (a market, a verdict, a take, an agent card) answer null: nothing yet.
        const empty = (udfPath: string) => (/:(market|verdict|takeFor|card|get|publicMarketRecord)$/.test(udfPath) ? null : []);
        const modifications = msg.modifications.map((q: { type: string; queryId: number; udfPath: string }) =>
          q.type === "Remove" ? { type: "QueryRemoved", queryId: q.queryId } : { type: "QueryUpdated", queryId: q.queryId, value: empty(q.udfPath), logLines: [], journal: null },
        );
        const ts = Buffer.alloc(8);
        ts.writeBigUInt64LE(BigInt(++timestamp));
        const end = { querySet: msg.newVersion, identity: 0, ts: ts.toString("base64") };
        ws.send(JSON.stringify({ type: "Transition", startVersion: version, endVersion: end, modifications }));
        version = end;
      });
    });
    await page.route(/\/(?:ingest|_vercel\/insights)\//, (route) => {
      const script = new URL(route.request().url()).pathname.endsWith(".js");
      return route.fulfill({ status: 200, contentType: script ? "application/javascript" : "application/json", body: script ? "" : "{}" });
    });
    await use();
  }, { auto: true }],
});
export { expect };
