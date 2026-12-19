import { timingSafeEqual } from "node:crypto";
import { Suspense } from "react";
import type { FeedbackEntry } from "@/app/api/feedback/route";
import { getStore } from "@/lib/store";

export const metadata = { title: "Feedback", robots: { index: false } };

const LABELS = ["", "Bilkul nahi", "Thoda sa", "Theek-thaak", "Kaafi had tak", "Ekdum Manjeet"];

function allowed(given: string | undefined) {
  const real = process.env.ADMIN_KEY;
  if (!real || !given) return false;
  const a = Buffer.from(real);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

export default function Admin({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<main className="admin">Loading...</main>}>
      <Feedback searchParams={searchParams} />
    </Suspense>
  );
}

async function Feedback({ searchParams }: { searchParams: PageProps<"/admin">["searchParams"] }) {
  const { key } = await searchParams;
  if (!allowed(typeof key === "string" ? key : undefined)) {
    return (
      <main className="admin">
        <h1>Not found</h1>
      </main>
    );
  }

  const rows = (await getStore().listFeedback(500))
    .map((r) => {
      try {
        return JSON.parse(r) as FeedbackEntry;
      } catch {
        return null;
      }
    })
    .filter((r): r is FeedbackEntry => r !== null);

  const avg = rows.length ? rows.reduce((s, r) => s + r.rating, 0) / rows.length : 0;

  return (
    <main className="admin">
      <h1>Kitna real laga?</h1>
      <p>
        {rows.length} ratings, average {avg.toFixed(1)} out of 5
      </p>
      {rows.map((r) => (
        <article key={`${r.at}-${r.visitor}`} className="admin-entry">
          <strong>
            {r.rating}/5, {LABELS[r.rating]}
          </strong>{" "}
          <span>
            from {r.name || "someone"}, {new Date(r.at).toLocaleString("en-CA")}, asked {r.where === "limit" ? "at the limit" : "mid-chat"}
          </span>
          {r.note && <p>{r.note}</p>}
          {r.transcript.length > 0 && (
            <details>
              <summary>Chat ({r.transcript.length} messages)</summary>
              {r.transcript.map((t, i) => (
                <p key={i}>
                  <b>{t.role === "user" ? "Them" : "AI Manjeet"}:</b> {t.content}
                </p>
              ))}
            </details>
          )}
        </article>
      ))}
    </main>
  );
}
