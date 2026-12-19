import "server-only";
import { readFileSync } from "node:fs";
import path from "node:path";

let cached: string | null = null;

/**
 * Loads the persona prompt exactly as persona_ai.py does: the whole file, unchanged.
 * Locally, PERSONA_PROMPT_PATH points at the file in Gen-AI/05-persona.
 * On Vercel, paste the file's text into PERSONA_PROMPT instead.
 */
export function getSystemPrompt(): string {
  if (cached) return cached;

  const inline = process.env.PERSONA_PROMPT;
  if (inline && inline.trim()) {
    cached = inline;
    return cached;
  }

  const file = process.env.PERSONA_PROMPT_PATH;
  if (!file) {
    throw new Error("Set PERSONA_PROMPT_PATH or PERSONA_PROMPT in .env.local");
  }
  cached = readFileSync(path.resolve(/* turbopackIgnore: true */ process.cwd(), file), "utf-8");
  return cached;
}
