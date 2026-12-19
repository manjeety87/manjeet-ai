import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

const COOKIE = "mj_vid";
const ONE_YEAR = 60 * 60 * 24 * 365;

let devSecret: string | null = null;

function secret(): string {
  const s = process.env.COOKIE_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") throw new Error("COOKIE_SECRET is not set");
  devSecret ??= randomUUID();
  return devSecret;
}

function sign(id: string): string {
  return createHmac("sha256", secret()).update(id).digest("base64url");
}

/** Reads the signed browser id, or makes a new one. A forged or edited cookie is ignored. */
export function getVisitor(req: NextRequest): { id: string; isNew: boolean } {
  const raw = req.cookies.get(COOKIE)?.value;
  if (raw) {
    const [id, sig] = raw.split(".");
    if (id && sig) {
      const expected = Buffer.from(sign(id));
      const given = Buffer.from(sig);
      if (expected.length === given.length && timingSafeEqual(expected, given)) {
        return { id, isNew: false };
      }
    }
  }
  return { id: randomUUID(), isNew: true };
}

export function setVisitorCookie(res: NextResponse, id: string) {
  res.cookies.set(COOKIE, `${id}.${sign(id)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ONE_YEAR,
  });
}

/** The network address, hashed so raw IPs are never stored. */
export function getNetworkKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip = forwarded || req.headers.get("x-real-ip") || "local";
  return createHash("sha256").update(`${ip}:${secret()}`).digest("hex").slice(0, 24);
}
