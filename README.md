# Manjeet, AI version

Chat with an AI that texts like Manjeet: Hinglish, short WhatsApp-style replies. It uses the same prompt, model (`gpt-5.4-mini`) and temperature (0.8) as the terminal version in `Gen-AI/05-persona/persona_ai.py`.

## Run locally

```bash
cp .env.example .env.local   # fill OPENAI_API_KEY, COOKIE_SECRET, ADMIN_KEY
npm install
npm run dev
```

Set `MOCK_REPLIES=1` to try the UI with fake replies, without spending tokens.

## How the budget is protected

- 10 messages per browser. The 24-hour window starts with the first message, so the time it refills is shown on screen.
- 30 per network and 200 for the whole site per UTC day, so clearing cookies doesn't get unlimited messages.
- A failed reply is refunded. `bye`, `exit` and `quit` are answered in the browser, like the terminal, and cost nothing.
- The system prompt is sent first and unchanged on every call, so OpenAI caches it automatically (cached input is 90% cheaper).
- Also set a hard monthly budget on the OpenAI project.

## Feedback

After the 3rd reply, the chat asks once: "Ab tak kitna Manjeet jaisa laga?" (1 to 5). If someone skips it, it asks again when they hit the limit. Sharing the chat with the rating is opt-in. Ratings are at `/admin?key=ADMIN_KEY`.

## Illustrations

Drop drawings into `public/illustrations/` and set their paths in `src/lib/illustrations.ts`. Until then, simple word stickers (`STAND_INS` in the same file) fill each spot.

## Deploy (Vercel)

Add the env vars from `.env.example`. There is no `Gen-AI` folder on Vercel, so paste the prompt text into `PERSONA_PROMPT` instead of `PERSONA_PROMPT_PATH`. Add Upstash Redis (free tier) from the Vercel marketplace. The app refuses to start limits without it in production.
