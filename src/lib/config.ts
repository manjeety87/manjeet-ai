// Same model and temperature as 05-persona/persona_ai.py, so replies match the terminal.
export const MODEL = "gpt-5.4-mini";
export const TEMPERATURE = 0.8;

// Safety ceiling only. Persona replies are short, so normal replies never reach it.
export const MAX_OUTPUT_TOKENS = 500;

// Budget guards. Each window starts at the first message and lasts 24 hours.
export const LIMITS = {
  perBrowser: 10,
  perNetwork: 30,
  sitePerDay: 200,
  windowSeconds: 24 * 60 * 60,
} as const;

// Input guards, so nobody can send a huge history and burn tokens.
export const MAX_USER_CHARS = 500;
export const MAX_ASSISTANT_CHARS = 2000;
// 10 messages a day means at most 10 user + 10 assistant turns in one chat.
export const MAX_HISTORY = LIMITS.perBrowser * 2;

// The terminal script answers these without calling the model.
export const EXIT_WORDS = ["exit", "quit", "bye"];
export const EXIT_REPLY = "By 🥹✌🏼";

// Ask "how real did it feel?" once, after this many replies.
export const FEEDBACK_AFTER_REPLIES = 3;
