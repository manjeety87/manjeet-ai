import "server-only";
import { Redis } from "@upstash/redis";

export type Hit = { count: number; ttlSeconds: number };

export interface Store {
  /** Current count and seconds left in the window (0 if no window yet). */
  peek(key: string): Promise<Hit>;
  /** Adds one. The first hit starts a window of `windowSeconds`. */
  hit(key: string, windowSeconds: number): Promise<Hit>;
  /** Gives one back, for when the model call fails. */
  refund(key: string): Promise<void>;
  addFeedback(entry: string): Promise<void>;
  listFeedback(limit: number): Promise<string[]>;
}

const FEEDBACK_KEY = "feedback";

class RedisStore implements Store {
  constructor(private redis: Redis) {}

  async peek(key: string): Promise<Hit> {
    const [count, ttl] = await this.redis.pipeline().get<number>(key).ttl(key).exec<[number | null, number]>();
    return { count: Number(count ?? 0), ttlSeconds: Math.max(ttl, 0) };
  }

  async hit(key: string, windowSeconds: number): Promise<Hit> {
    // SET NX EX starts the window only on the first hit; INCR keeps the TTL.
    const [, count, ttl] = await this.redis
      .pipeline()
      .set(key, 0, { nx: true, ex: windowSeconds })
      .incr(key)
      .ttl(key)
      .exec<[unknown, number, number]>();
    return { count, ttlSeconds: Math.max(ttl, 0) };
  }

  async refund(key: string): Promise<void> {
    const left = await this.redis.decr(key);
    if (left < 0) await this.redis.set(key, 0, { keepTtl: true });
  }

  async addFeedback(entry: string): Promise<void> {
    await this.redis.lpush(FEEDBACK_KEY, entry);
  }

  async listFeedback(limit: number): Promise<string[]> {
    const rows = await this.redis.lrange<unknown>(FEEDBACK_KEY, 0, limit - 1);
    // Upstash parses JSON automatically; turn it back into strings for one code path.
    return rows.map((r) => (typeof r === "string" ? r : JSON.stringify(r)));
  }
}

/** For local development only. Serverless instances do not share memory. */
class MemoryStore implements Store {
  private counts = new Map<string, { n: number; expires: number }>();
  private feedback: string[] = [];

  private live(key: string) {
    const row = this.counts.get(key);
    if (row && row.expires <= Date.now()) {
      this.counts.delete(key);
      return undefined;
    }
    return row;
  }

  async peek(key: string): Promise<Hit> {
    const row = this.live(key);
    if (!row) return { count: 0, ttlSeconds: 0 };
    return { count: row.n, ttlSeconds: Math.ceil((row.expires - Date.now()) / 1000) };
  }

  async hit(key: string, windowSeconds: number): Promise<Hit> {
    let row = this.live(key);
    if (!row) {
      row = { n: 0, expires: Date.now() + windowSeconds * 1000 };
      this.counts.set(key, row);
    }
    row.n += 1;
    return { count: row.n, ttlSeconds: Math.ceil((row.expires - Date.now()) / 1000) };
  }

  async refund(key: string): Promise<void> {
    const row = this.live(key);
    if (row) row.n = Math.max(0, row.n - 1);
  }

  async addFeedback(entry: string): Promise<void> {
    this.feedback.unshift(entry);
  }

  async listFeedback(limit: number): Promise<string[]> {
    return this.feedback.slice(0, limit);
  }
}

const globalForStore = globalThis as unknown as { __store?: Store };

export function getStore(): Store {
  if (globalForStore.__store) return globalForStore.__store;

  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;

  if (url && token) {
    globalForStore.__store = new RedisStore(new Redis({ url, token }));
  } else {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Redis is not configured. Limits would not work across serverless instances.");
    }
    console.warn("[store] No Upstash env vars, using in-memory store (dev only).");
    globalForStore.__store = new MemoryStore();
  }
  return globalForStore.__store;
}
