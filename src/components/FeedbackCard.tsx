"use client";

import { useEffect, useRef, useState } from "react";
import { Illustration } from "./Illustration";

export type Turn = { role: "user" | "assistant"; content: string };

const RATINGS = [
  { value: 1, emoji: "😐", label: "Bilkul nahi" },
  { value: 2, emoji: "🥲", label: "Thoda sa" },
  { value: 3, emoji: "🙂", label: "Theek-thaak" },
  { value: 4, emoji: "😊", label: "Kaafi had tak" },
  { value: 5, emoji: "🫡", label: "Ekdum Manjeet" },
];

const TILTS = ["-3deg", "2deg", "-1.5deg", "3deg", "-2deg"];

type Props = {
  where: "chat" | "limit";
  transcript: Turn[];
  onDone: () => void;
  onLater?: () => void;
};

export function FeedbackCard({ where, transcript, onDone, onLater }: Props) {
  const [rating, setRating] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [name, setName] = useState("");
  const [shareChat, setShareChat] = useState(false);
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const moreRef = useRef<HTMLDivElement>(null);

  // After a sticker is picked, bring the note box into view so it isn't hidden under the composer.
  const hasRating = rating !== null;
  useEffect(() => {
    if (!hasRating) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    moreRef.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  }, [hasRating]);

  async function submit() {
    if (!rating) return;
    setState("sending");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rating, note, name, where, transcript: shareChat ? transcript : [] }),
      });
      if (!res.ok) throw new Error(String(res.status));
      setState("sent");
      onDone();
    } catch {
      setState("error");
    }
  }

  if (state === "sent") {
    return (
      <div className="fb-card fb-thanks" role="status">
        <Illustration name="thanks" alt="" className="fb-thanks-art" />
        <p>Sticker mil gaya, thanks! 🫡</p>
      </div>
    );
  }

  return (
    <section className="fb-card" aria-labelledby={`fb-title-${where}`}>
      <h2 id={`fb-title-${where}`} className="fb-title">
        {where === "limit" ? "Jaate jaate: kitna Manjeet jaisa laga?" : "Ab tak kitna Manjeet jaisa laga?"}
      </h2>

      <div className="fb-stickers" role="group" aria-label="How much did it sound like Manjeet?">
        {RATINGS.map((r, i) => (
          <button
            key={r.value}
            type="button"
            aria-pressed={rating === r.value}
            className="sticker-btn press"
            style={{ ["--tilt" as string]: TILTS[i] }}
            onClick={() => setRating(r.value)}
          >
            <span aria-hidden="true">{r.emoji}</span> {r.label}
          </button>
        ))}
      </div>

      {rating !== null && (
        <div className="fb-more" ref={moreRef}>
          <label className="fb-label" htmlFor={`fb-note-${where}`}>
            {rating >= 4 ? "Kuch aur bolna hai? (optional)" : "Kya odd laga? Asli Manjeet kya bolta? (optional)"}
          </label>
          <textarea
            id={`fb-note-${where}`}
            className="field fb-note"
            rows={2}
            maxLength={1000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={rating >= 4 ? "Jo mann mein aaye" : "Woh toh 'Ohk' bolta bas"}
          />
          <label className="fb-label" htmlFor={`fb-name-${where}`}>
            Tumhara naam (optional)
          </label>
          <input
            id={`fb-name-${where}`}
            className="field"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
          />
          <label className="fb-check">
            <input type="checkbox" checked={shareChat} onChange={(e) => setShareChat(e.target.checked)} />
            Ye chat bhi Manjeet ko bhejo, taaki woh dekh sake kaunsa reply off tha
          </label>
          <div className="fb-actions">
            <button type="button" className="btn-primary press" onClick={submit} disabled={state === "sending"}>
              {state === "sending" ? "Bhej rahe hain..." : "Rating bhejo"}
            </button>
            {state === "error" && <span className="fb-error">Nahi gaya. Ek baar aur try karo.</span>}
          </div>
        </div>
      )}

      {rating === null && onLater && (
        <button type="button" className="link-btn" onClick={onLater}>
          Baad mein
        </button>
      )}
    </section>
  );
}
