"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EXIT_REPLY, EXIT_WORDS, FEEDBACK_AFTER_REPLIES, MAX_ASSISTANT_CHARS, MAX_HISTORY, MAX_USER_CHARS } from "@/lib/config";
import { FeedbackCard, type Turn } from "./FeedbackCard";
import { Illustration } from "./Illustration";

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  /** Answered in the browser (like "bye" in the terminal). Not sent to the model, not counted. */
  local?: boolean;
  streaming?: boolean;
  failed?: boolean;
};

type Quota = { remaining: number; limit: number; resetAt: number | null };
type Notice = { kind: "network" | "site" | "error"; text: string } | null;

const CHAT_KEY = "mj_chat_v1";
const FEEDBACK_KEY = "mj_feedback_v1";

const STARTERS = ["Hii", "Kya kar rahe ho?", "Khaya kuch?", "CodeLab kya hai?"];
const STARTER_TILTS = ["-3deg", "2deg", "-1.5deg", "2.5deg"];

const uid = () => Math.random().toString(36).slice(2, 10);

function formatReset(ms: number): string {
  const when = new Date(ms);
  const time = when.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const today = new Date();
  const tomorrow = new Date(today);
  tomorrow.setDate(today.getDate() + 1);
  if (when.toDateString() === today.toDateString()) return `aaj ${time}`;
  if (when.toDateString() === tomorrow.toDateString()) return `kal ${time}`;
  return when.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" });
}

/** Short replies like "Hieee" become a big sticker, the way Manjeet's one-word replies land. */
const isSticker = (m: Message) => m.role === "assistant" && !m.streaming && m.content.length <= 12 && !m.content.includes("\n");

function readSavedChat(): Message[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CHAT_KEY) ?? "[]") as Message[];
    return Array.isArray(saved) ? saved.filter((m) => !m.streaming && !m.failed && typeof m.content === "string") : [];
  } catch {
    return [];
  }
}

const toTranscript = (list: Message[]): Turn[] =>
  list.filter((m) => !m.local && !m.failed && !m.streaming && m.content).map(({ role, content }) => ({ role, content }));

/**
 * The chat stays saved across days, but the server accepts at most MAX_HISTORY turns.
 * Within one day's 10 messages this is the whole chat; after that the oldest turns drop off.
 */
const toHistory = (list: Message[], text: string): Turn[] => [
  ...toTranscript(list)
    .slice(-(MAX_HISTORY - 2)) // an even count, so it starts with the person's turn
    .map((t) => (t.role === "assistant" ? { ...t, content: t.content.slice(0, MAX_ASSISTANT_CHARS) } : t)),
  { role: "user", content: text },
];

/** Auto-scroll only follows new text while the reader is within this many pixels of the bottom. */
const NEAR_BOTTOM = 64;

export function Chat() {
  // This component only renders in the browser (see ChatLoader), so storage is safe to read here.
  const [messages, setMessages] = useState<Message[]>(readSavedChat);
  const [quota, setQuota] = useState<Quota | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [feedbackDone, setFeedbackDone] = useState(() => localStorage.getItem(FEEDBACK_KEY) === "done");
  const [feedbackLater, setFeedbackLater] = useState(false);
  // Keeps the card on screen after sending, so the thank-you is actually seen.
  const [justRated, setJustRated] = useState(false);
  // The chat that "Naya chat" cleared, so one wrong tap can be undone.
  const [clearedChat, setClearedChat] = useState<Message[]>([]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);

  const loadQuota = useCallback(() => {
    fetch("/api/status", { cache: "no-store" })
      .then((res) => res.json())
      .then((data) => setQuota(data.quota))
      .catch(() => setQuota({ remaining: 10, limit: 10, resetAt: null }));
  }, []);

  // Ask the server how many messages are left. Reading it costs nothing.
  useEffect(loadQuota, [loadQuota]);

  // Keep the chat across refreshes.
  useEffect(() => {
    localStorage.setItem(CHAT_KEY, JSON.stringify(messages.filter((m) => !m.streaming && !m.failed)));
  }, [messages]);

  // When the 24-hour window ends, fetch the fresh 10 without a reload.
  useEffect(() => {
    if (!quota?.resetAt || quota.remaining > 0) return;
    const wait = quota.resetAt - Date.now() + 1500;
    if (wait > 2 ** 31 - 1) return;
    const t = setTimeout(loadQuota, Math.max(wait, 0));
    return () => clearTimeout(t);
  }, [quota, loadQuota]);

  const replies = messages.filter((m) => m.role === "assistant" && !m.local && !m.streaming && !m.failed).length;
  // Wait for the 10th reply to finish before showing the limit screen.
  const outOfMessages = quota !== null && quota.remaining <= 0 && !busy;
  const askFeedback = !feedbackDone || justRated;
  const showInlineFeedback = askFeedback && !feedbackLater && !outOfMessages && replies >= FEEDBACK_AFTER_REPLIES && !busy;

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || messages.length === 0 || !stickToBottom.current) return;
    if (outOfMessages) {
      // Start at the last reply, so it and the limit title are both readable on small phones.
      const rows = el.querySelectorAll(".row");
      rows[rows.length - 1]?.scrollIntoView({ block: "start" });
    } else {
      el.scrollTo({ top: el.scrollHeight });
    }
  }, [messages, notice, showInlineFeedback, outOfMessages]);

  function onScroll() {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM;
  }

  function markFeedbackDone() {
    setFeedbackDone(true);
    setJustRated(true);
    localStorage.setItem(FEEDBACK_KEY, "done");
  }

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || busy || outOfMessages) return;
    setNotice(null);
    setInput("");
    setJustRated(false);
    setClearedChat([]);
    stickToBottom.current = true;

    // Same as the terminal: exit, quit and bye get his goodbye without calling the model.
    if (EXIT_WORDS.includes(text.toLowerCase())) {
      setMessages((list) => [
        ...list,
        { id: uid(), role: "user", content: text, local: true },
        { id: uid(), role: "assistant", content: EXIT_REPLY, local: true },
      ]);
      return;
    }

    const userMsg: Message = { id: uid(), role: "user", content: text };
    const replyId = uid();
    const history = toHistory(messages, text);

    setMessages((list) => [...list, userMsg, { id: replyId, role: "assistant", content: "", streaming: true }]);
    setBusy(true);

    const dropReply = () => setMessages((list) => list.filter((m) => m.id !== replyId));
    const failUser = () => setMessages((list) => list.map((m) => (m.id === userMsg.id ? { ...m, failed: true } : m)));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });

      if (res.status === 429) {
        const data = await res.json().catch(() => null);
        if (data?.quota) setQuota(data.quota);
        dropReply();
        setMessages((list) => list.filter((m) => m.id !== userMsg.id));
        setInput(text);
        if (data?.reason === "network") {
          setNotice({ kind: "network", text: "Is network se aaj kaafi messages ho gaye. Thodi der baad try karo." });
        } else if (data?.reason === "site") {
          setNotice({ kind: "site", text: "Aaj ke liye poori site ka quota khatam. Kal phir aana." });
        }
        return;
      }

      if (!res.ok || !res.body) throw new Error(String(res.status));

      const remaining = Number(res.headers.get("x-remaining"));
      const resetAt = Number(res.headers.get("x-reset-at"));
      setQuota((q) => ({
        remaining: Number.isFinite(remaining) ? remaining : (q?.remaining ?? 0),
        limit: Number(res.headers.get("x-limit")) || q?.limit || 10,
        resetAt: resetAt || q?.resetAt || null,
      }));

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let full = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        full += decoder.decode(value, { stream: true });
        const snapshot = full;
        setMessages((list) => list.map((m) => (m.id === replyId ? { ...m, content: snapshot } : m)));
      }

      if (!full.trim()) throw new Error("empty");
      setMessages((list) => list.map((m) => (m.id === replyId ? { ...m, content: full.trim(), streaming: false } : m)));
    } catch {
      dropReply();
      failUser();
      setNotice({ kind: "error", text: "Reply nahi aaya. Internet check karke dobara bhejo, ye message count nahi hua." });
      loadQuota();
    } finally {
      setBusy(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }

  function retry(failed: Message) {
    setMessages((list) => list.filter((m) => m.id !== failed.id));
    send(failed.content);
  }

  function newChat() {
    setClearedChat(messages.filter((m) => !m.failed));
    setMessages([]);
    setNotice(null);
    setJustRated(false);
    inputRef.current?.focus();
  }

  function undoNewChat() {
    stickToBottom.current = true;
    setMessages(clearedChat);
    setClearedChat([]);
    inputRef.current?.focus();
  }

  const mood = busy ? "typing..." : outOfMessages ? "Kal milte hain" : "Kuch bhi poochho";
  const avatar = busy ? "avatarTyping" : outOfMessages ? "avatarSleepy" : "avatar";
  const lowOnMessages = quota !== null && quota.remaining > 0 && quota.remaining <= 2;

  return (
    <div className="app">
      <div className="phone">
        <header className="head">
          <Illustration name={avatar} alt="Manjeet" className="avatar" />
          <div className="head-text">
            <h1 className="name">Manjeet</h1>
            <p className="mood" aria-live="polite">
              {mood}
            </p>
            <span className="badge">AI version, not him live</span>
          </div>
          {messages.length > 0 && !busy && !outOfMessages && (
            <button type="button" className="new-chat press" onClick={newChat} aria-label="Naya chat" title="Naya chat">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
              </svg>
            </button>
          )}
        </header>

        <div className="scroll" ref={scrollRef} onScroll={onScroll}>
          <div className="thread" role="log" aria-live="polite" aria-relevant="additions">
            {messages.length === 0 && !outOfMessages && (
              <div className="empty">
                <Illustration name="empty" alt="" className="empty-art" />
                <p className="empty-text">
                  Ye Manjeet ka AI version hai. Uske apne chats se seekha hai. Kuch bhi poochho, reply uske style mein aayega.
                </p>
                <div className="starters" role="group" aria-label="Try one of these">
                  {STARTERS.map((s, i) => (
                    <button
                      key={s}
                      type="button"
                      className="starter press"
                      style={{ ["--tilt" as string]: STARTER_TILTS[i] }}
                      onClick={() => send(s)}
                      disabled={busy || quota === null}
                    >
                      {s}
                    </button>
                  ))}
                </div>
                {clearedChat.length > 0 && (
                  <button type="button" className="link-btn undo" onClick={undoNewChat}>
                    Purani chat wapas lao
                  </button>
                )}
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`row ${m.role}`}>
                <div className={`bubble ${m.role} ${isSticker(m) ? "sticker" : ""} ${m.failed ? "failed" : ""}`}>
                  {m.streaming && !m.content ? (
                    <span className="dots" role="status" aria-label="Manjeet is typing">
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    m.content
                  )}
                </div>
                {m.failed && (
                  <button type="button" className="link-btn retry" onClick={() => retry(m)}>
                    Nahi gaya. Dobara bhejo
                  </button>
                )}
              </div>
            ))}

            {notice && (
              <p className={`notice ${notice.kind}`} role="alert">
                {notice.text}
              </p>
            )}

            {showInlineFeedback && (
              <FeedbackCard
                where="chat"
                transcript={toTranscript(messages)}
                onDone={markFeedbackDone}
                onLater={() => setFeedbackLater(true)}
              />
            )}

            {outOfMessages && (
              <div className="limit">
                <Illustration name="limit" alt="" className="limit-art" />
                <h2 className="limit-title">Aaj ke 10 messages ho gaye</h2>
                <p className="limit-text">
                  {quota?.resetAt ? `Naye 10 messages ${formatReset(quota.resetAt)} milenge.` : "Thodi der mein naye messages milenge."} Tab tak
                  chat yahin saved hai.
                </p>
                {askFeedback && <FeedbackCard where="limit" transcript={toTranscript(messages)} onDone={markFeedbackDone} />}
              </div>
            )}
          </div>
        </div>

        {!outOfMessages && (
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              send(input);
            }}
          >
            <div className="composer-row">
              <label htmlFor="msg" className="sr-only">
                Message
              </label>
              <input
                id="msg"
                ref={inputRef}
                className="field composer-input"
                type="text"
                placeholder="Type a message"
                autoComplete="off"
                enterKeyHint="send"
                maxLength={MAX_USER_CHARS}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={quota === null}
              />
              <button type="submit" className="send press" aria-label="Send" disabled={busy || !input.trim() || quota === null}>
                <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 19V5" />
                  <path d="m5 12 7-7 7 7" />
                </svg>
              </button>
            </div>
            <p className={`count ${lowOnMessages ? "low" : ""}`}>
              {quota === null
                ? "Checking your messages..."
                : `${quota.remaining} of ${quota.limit} messages left${quota.resetAt && quota.remaining < quota.limit ? `, full 10 back ${formatReset(quota.resetAt)}` : ""}`}
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
