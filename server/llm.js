// Sarvam-hosted chat completion that must answer with one JSON object.
// Docs: https://docs.sarvam.ai/api-reference/chat/chat-completions-v2
import { errorForResponse, SpeechError } from './sarvam.js';

const CHAT_URL = 'https://api.sarvam.ai/v2/chat/completions';
export const CHAT_MODEL = 'gemma4';
const TIMEOUT_MS = 30_000;

export function parseJsonObject(content) {
  const match = String(content ?? '').match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return JSON.parse(match[0]);
  } catch {
    return null;
  }
}

/** temperature 0 for judgements; a little higher when a hint should vary. */
export async function askJson({ system, user, apiKey, temperature = 0, fetchImpl = fetch }) {
  let response;
  try {
    response = await fetchImpl(CHAT_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: CHAT_MODEL,
        // gemma4 does not reason unless reasoning_effort is set.
        temperature,
        max_tokens: 400,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new SpeechError('ai_unreachable', 502, 'AI service tak connect nahi ho paya. Retry karein.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    console.warn(`Sarvam chat error: HTTP ${response.status} ${body?.error?.code ?? ''}`.trim());
    throw errorForResponse(response.status, body?.error?.code);
  }
  const result = parseJsonObject(body?.choices?.[0]?.message?.content);
  if (!result) throw new SpeechError('ai_bad_response', 502, 'AI service se jawab samajh nahi aaya. Retry karein.');
  return result;
}
