// Sarvam speech-to-text.
// Docs: https://docs.sarvam.ai/api-reference/speech-to-text/transcribe
const STT_URL = 'https://api.sarvam.ai/speech-to-text';
const STT_MODEL = 'saaras:v4';
const TIMEOUT_MS = 45_000;

export class SpeechError extends Error {
  constructor(code, status, message) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export function errorForResponse(status, apiCode) {
  if (status === 403 || status === 401) {
    return new SpeechError('speech_key_rejected', 502, 'Sarvam ne API key accept nahi ki. SARVAM_API_KEY check karein.');
  }
  if (status === 402 || apiCode === 'insufficient_quota_error') {
    return new SpeechError('speech_no_credits', 502, 'Sarvam account mein credits khatam hain.');
  }
  if (status === 429) {
    return new SpeechError('speech_busy', 503, 'Speech service abhi busy hai. Thodi der baad Retry karein.');
  }
  if (status >= 500) {
    return new SpeechError('speech_unavailable', 502, 'Speech service jawab nahi de rahi. Retry karein.');
  }
  return new SpeechError('speech_rejected', 502, 'Speech service yeh recording process nahi kar payi. Dobara record karein.');
}

export async function transcribeChunk({ wav, mode, languageCode, apiKey, fetchImpl = fetch }) {
  const form = new FormData();
  form.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
  form.append('model', STT_MODEL);
  form.append('mode', mode);
  form.append('language_code', languageCode);

  let response;
  try {
    response = await fetchImpl(STT_URL, {
      method: 'POST',
      headers: { 'api-subscription-key': apiKey },
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new SpeechError('speech_unreachable', 502, 'Speech service tak connect nahi ho paya. Internet check karke Retry karein.');
  }

  let body = null;
  try {
    body = await response.json();
  } catch {
    // Handled below: an unreadable body is an error whatever the status.
  }
  if (!response.ok) {
    // Log the status and Sarvam's error code only. Never log audio, text or the key.
    console.warn(`Sarvam STT error: HTTP ${response.status} ${body?.error?.code ?? ''}`.trim());
    throw errorForResponse(response.status, body?.error?.code);
  }
  if (typeof body?.transcript !== 'string') {
    throw new SpeechError('speech_bad_response', 502, 'Speech service se ajeeb jawab aaya. Retry karein.');
  }
  return body.transcript;
}
