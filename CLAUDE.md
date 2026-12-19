# manjeet-ai

Web chat for Manjeet's persona AI. The plan lives in `../Gen-AI/05-persona/WEB_PLAN.md`.

Rules:
- Do not change the persona prompt or `persona_ai.py`. The site must reply exactly like the terminal: same prompt file, model `gpt-5.4-mini`, temperature 0.8, full chat history.
- UI is Direction D "Sticker pack". Tokens live in `src/app/globals.css`.
- Illustrations are Manjeet's own drawings. Slots are listed in `src/lib/illustrations.ts`.
- Budget guards in `src/lib/config.ts`: 10 messages per browser per 24 h (window starts at the first message), 30 per network, 200 for the whole site per UTC day.
- Do not commit or push unless asked.

@AGENTS.md
