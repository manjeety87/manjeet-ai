import { NextRequest, NextResponse } from "next/server";
import OpenAI from "openai";
import {
  MAX_ASSISTANT_CHARS,
  MAX_HISTORY,
  MAX_OUTPUT_TOKENS,
  MAX_USER_CHARS,
  MODEL,
  TEMPERATURE,
} from "@/lib/config";
import { consume, type Quota } from "@/lib/limits";
import { getSystemPrompt } from "@/lib/prompt";
import { getNetworkKey, getVisitor, setVisitorCookie } from "@/lib/visitor";

export const maxDuration = 30;

type Turn = { role: "user" | "assistant"; content: string };

let client: OpenAI | null = null;
const openai = () => (client ??= new OpenAI());

function parseHistory(body: unknown): Turn[] | null {
  if (!body || typeof body !== "object" || !Array.isArray((body as { messages?: unknown }).messages)) return null;
  const raw = (body as { messages: unknown[] }).messages;
  if (raw.length === 0 || raw.length > MAX_HISTORY) return null;

  const turns: Turn[] = [];
  for (const m of raw) {
    if (!m || typeof m !== "object") return null;
    const { role, content } = m as Record<string, unknown>;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") return null;
    const text = content.trim();
    if (!text) return null;
    if (text.length > (role === "user" ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS)) return null;
    turns.push({ role, content: text });
  }
  return turns.at(-1)?.role === "user" ? turns : null;
}

function quotaHeaders(q: Quota): Record<string, string> {
  return {
    "x-remaining": String(q.remaining),
    "x-limit": String(q.limit),
    ...(q.resetAt ? { "x-reset-at": String(q.resetAt) } : {}),
  };
}

const MOCK = ["Hieee", "Haa, abhi 😊", "Code bhi mai, debug bhi mai? 😂 Pehle error bhej", "Ohk", "Let’s see"];

export async function POST(req: NextRequest) {
  const visitor = getVisitor(req);
  const finish = (res: NextResponse) => {
    if (visitor.isNew) setVisitorCookie(res, visitor.id);
    return res;
  };

  const history = parseHistory(await req.json().catch(() => null));
  if (!history) {
    return finish(NextResponse.json({ error: "bad_request" }, { status: 400 }));
  }

  const result = await consume(visitor.id, getNetworkKey(req));
  if (!result.ok) {
    return finish(
      NextResponse.json({ error: "limit", reason: result.reason, quota: result.quota }, { status: 429, headers: quotaHeaders(result.quota) }),
    );
  }

  const encoder = new TextEncoder();
  const headers = { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", ...quotaHeaders(result.quota) };

  // Mock replies for checking the UI without spending tokens. Dev only.
  if (process.env.MOCK_REPLIES === "1" && process.env.NODE_ENV !== "production") {
    const reply = MOCK[Math.floor(Math.random() * MOCK.length)];
    const body = new ReadableStream({
      async start(controller) {
        await new Promise((r) => setTimeout(r, 900));
        for (const word of reply.split(/(?<= )/)) {
          controller.enqueue(encoder.encode(word));
          await new Promise((r) => setTimeout(r, 70));
        }
        controller.close();
      },
    });
    return finish(new NextResponse(body, { headers }));
  }

  let stream;
  try {
    // Same call shape as persona_ai.py: system prompt first, then the whole chat.
    // Keeping the system prompt identical and first lets OpenAI cache it automatically.
    stream = await openai().chat.completions.create({
      model: MODEL,
      temperature: TEMPERATURE,
      max_completion_tokens: MAX_OUTPUT_TOKENS,
      messages: [{ role: "system", content: getSystemPrompt() }, ...history],
      prompt_cache_key: "manjeet-persona",
      stream: true,
    });
  } catch (err) {
    console.error("[chat] model call failed", err);
    await result.refund();
    return finish(NextResponse.json({ error: "model" }, { status: 502 }));
  }

  const body = new ReadableStream({
    async start(controller) {
      let sent = 0;
      try {
        for await (const chunk of stream) {
          const text = chunk.choices[0]?.delta?.content;
          if (text) {
            sent += text.length;
            controller.enqueue(encoder.encode(text));
          }
        }
        controller.close();
      } catch (err) {
        console.error("[chat] stream failed", err);
        // Nothing reached the person, so the message should not count.
        if (sent === 0) await result.refund();
        controller.error(err);
      }
    },
    cancel() {
      stream.controller.abort();
    },
  });

  return finish(new NextResponse(body, { headers }));
}
