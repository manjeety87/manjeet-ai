import "server-only";
import { LIMITS } from "./config";
import { getStore } from "./store";

export type LimitReason = "browser" | "network" | "site";

export type Quota = {
  remaining: number;
  limit: number;
  /** Epoch ms when this browser gets its 10 messages back. Null before the first message. */
  resetAt: number | null;
};

const keys = (visitorId: string, networkKey: string) => {
  const day = new Date().toISOString().slice(0, 10); // site cap resets at 00:00 UTC
  return {
    browser: `lim:v:${visitorId}`,
    network: `lim:ip:${networkKey}`,
    site: `lim:site:${day}`,
  };
};

const resetFrom = (ttlSeconds: number) => (ttlSeconds > 0 ? Date.now() + ttlSeconds * 1000 : null);

export async function readQuota(visitorId: string): Promise<Quota> {
  const hit = await getStore().peek(`lim:v:${visitorId}`);
  return {
    remaining: Math.max(0, LIMITS.perBrowser - hit.count),
    limit: LIMITS.perBrowser,
    resetAt: resetFrom(hit.ttlSeconds),
  };
}

/**
 * Checks all three limits before spending anything, then counts the message.
 * Returns a `refund` to call if the model request fails, so errors don't cost a message.
 */
export async function consume(visitorId: string, networkKey: string) {
  const store = getStore();
  const k = keys(visitorId, networkKey);

  const [browser, network, site] = await Promise.all([store.peek(k.browser), store.peek(k.network), store.peek(k.site)]);

  const blocked: LimitReason | null =
    browser.count >= LIMITS.perBrowser
      ? "browser"
      : network.count >= LIMITS.perNetwork
        ? "network"
        : site.count >= LIMITS.sitePerDay
          ? "site"
          : null;

  if (blocked) {
    const ttl = blocked === "browser" ? browser.ttlSeconds : blocked === "network" ? network.ttlSeconds : site.ttlSeconds;
    return {
      ok: false as const,
      reason: blocked,
      quota: { remaining: Math.max(0, LIMITS.perBrowser - browser.count), limit: LIMITS.perBrowser, resetAt: resetFrom(ttl) },
    };
  }

  const [b] = await Promise.all([
    store.hit(k.browser, LIMITS.windowSeconds),
    store.hit(k.network, LIMITS.windowSeconds),
    store.hit(k.site, 2 * 24 * 60 * 60),
  ]);

  return {
    ok: true as const,
    quota: { remaining: Math.max(0, LIMITS.perBrowser - b.count), limit: LIMITS.perBrowser, resetAt: resetFrom(b.ttlSeconds) },
    refund: () => Promise.all([store.refund(k.browser), store.refund(k.network), store.refund(k.site)]).then(() => undefined),
  };
}
