import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/store";
import { getNetworkKey, getVisitor } from "@/lib/visitor";


export type FeedbackEntry = {
  at: number;
  visitor: string;
  rating: number; // 1 = not like Manjeet at all, 5 = exactly like him
  note?: string;
  name?: string;
  where: "chat" | "limit";
  transcript: { role: "user" | "assistant"; content: string }[];
};

const clip = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const rating = Number(body?.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  // One rating burst per network per minute is plenty; stops spam filling Redis.
  const store = getStore();
  const spam = await store.hit(`fb:${getNetworkKey(req)}`, 60);
  if (spam.count > 5) return NextResponse.json({ error: "slow_down" }, { status: 429 });

  const transcript = Array.isArray(body?.transcript)
    ? body.transcript
        .slice(-20)
        .filter((t: unknown): t is { role: "user" | "assistant"; content: string } => {
          const m = t as Record<string, unknown>;
          return (m?.role === "user" || m?.role === "assistant") && typeof m?.content === "string";
        })
        .map((t: { role: "user" | "assistant"; content: string }) => ({ role: t.role, content: t.content.slice(0, 2000) }))
    : [];

  const entry: FeedbackEntry = {
    at: Date.now(),
    visitor: getVisitor(req).id.slice(0, 8),
    rating,
    note: clip(body?.note, 1000),
    name: clip(body?.name, 60),
    where: body?.where === "limit" ? "limit" : "chat",
    transcript,
  };

  await store.addFeedback(JSON.stringify(entry));
  return NextResponse.json({ ok: true });
}
