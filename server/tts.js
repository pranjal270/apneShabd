// Sarvam text-to-speech, used to read her own English sentences aloud.
// Docs: https://docs.sarvam.ai/api-reference/text-to-speech/convert
import { errorForResponse, SpeechError } from './sarvam.js';

const TTS_URL = 'https://api.sarvam.ai/text-to-speech';
export const TTS_MAX_CHARS = 2500;

/** Returns a WAV buffer. The text is sent exactly as given. */
export async function speak({ text, apiKey, fetchImpl = fetch }) {
  let response;
  try {
    response = await fetchImpl(TTS_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, language_code: 'en-IN', model: 'bulbul:v3', pace: 0.9, output_audio_codec: 'wav' }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new SpeechError('speech_unreachable', 502, 'Speech service tak connect nahi ho paya. Retry karein.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    console.warn(`Sarvam TTS error: HTTP ${response.status} ${body?.error?.code ?? ''}`.trim());
    throw errorForResponse(response.status, body?.error?.code);
  }
  if (!Array.isArray(body?.audios) || !body.audios.length) {
    throw new SpeechError('speech_bad_response', 502, 'Speech service se ajeeb jawab aaya. Retry karein.');
  }
  return Buffer.from(body.audios.join(''), 'base64');
}
