import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { encodeWav, hasSound, parseWav, splitAtQuietPoints } from '../server/wav.js';

const RATE = 16000;
const questionsPath = fileURLToPath(new URL('../data/questions.json', import.meta.url));

/** A tone standing in for speech, with optional silent gaps given as [from, to] seconds. */
function tone(seconds, gaps = []) {
  const samples = new Int16Array(Math.round(seconds * RATE));
  for (let i = 0; i < samples.length; i += 1) {
    const t = i / RATE;
    const quiet = gaps.some(([from, to]) => t >= from && t < to);
    samples[i] = quiet ? 0 : Math.round(8000 * Math.sin(2 * Math.PI * 220 * t));
  }
  return samples;
}

// The Sarvam call is replaced here only; the app itself never fakes a result.
function fakeSarvam(replies) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  };
  return { calls, fetchImpl };
}

async function withServer(options, run) {
  const server = createApp({ apiKey: 'test-key', questionsPath, ...options }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    return await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    server.close();
  }
}

async function transcribe(base, samples, kind = 'explanation') {
  const form = new FormData();
  form.append('kind', kind);
  form.append('audio', new Blob([encodeWav(samples, RATE)], { type: 'audio/wav' }), 'speech.wav');
  const response = await fetch(`${base}/api/transcribe`, { method: 'POST', body: form });
  return { status: response.status, body: await response.json() };
}

test('WAV encode and parse round-trips', () => {
  const samples = tone(0.5);
  const parsed = parseWav(encodeWav(samples, RATE));
  assert.equal(parsed.sampleRate, RATE);
  assert.deepEqual(parsed.samples, samples);
});

test('silence is not speech', () => {
  assert.equal(hasSound(new Int16Array(RATE * 3), RATE), false);
  assert.equal(hasSound(tone(1), RATE), true);
});

test('90 s audio is split under 30 s, at the pauses, losing no samples', () => {
  const samples = tone(90, [[24, 25], [49, 50], [73, 74]]);
  const chunks = splitAtQuietPoints(samples, RATE);
  assert.equal(chunks.length, 4);
  assert.ok(chunks.every((c) => c.length <= 28 * RATE));
  assert.equal(chunks.reduce((n, c) => n + c.length, 0), samples.length);
  let position = 0;
  for (const [i, pause] of [[0, 24], [1, 49], [2, 73]]) {
    position += chunks[i].length;
    assert.ok(position / RATE >= pause && position / RATE <= pause + 1, `cut ${i} at ${position / RATE}`);
  }
});

test('explanation uses translit; chunk transcripts are joined unchanged', async () => {
  const sarvam = fakeSarvam([{ body: { transcript: 'paani ki wajah se' } }, { body: { transcript: 'friction kam ho jata hai' } }]);
  await withServer({ fetchImpl: sarvam.fetchImpl }, async (base) => {
    const { status, body } = await transcribe(base, tone(40, [[24, 25]]));
    assert.equal(status, 200);
    assert.equal(body.transcript, 'paani ki wajah se friction kam ho jata hai');
    assert.equal(body.chunks, 2);
  });
  const { url, options } = sarvam.calls[0];
  assert.equal(url, 'https://api.sarvam.ai/speech-to-text');
  assert.equal(options.headers['api-subscription-key'], 'test-key');
  assert.equal(options.body.get('model'), 'saaras:v4');
  assert.equal(options.body.get('mode'), 'translit');
  assert.equal(options.body.get('language_code'), 'hi-IN');
});

test('English sentence uses verbatim and keeps grammar mistakes as returned', async () => {
  const sarvam = fakeSarvam([{ body: { transcript: 'water make floor slippery' } }]);
  await withServer({ fetchImpl: sarvam.fetchImpl }, async (base) => {
    const { body } = await transcribe(base, tone(3), 'sentence');
    assert.equal(body.transcript, 'water make floor slippery');
  });
  assert.equal(sarvam.calls[0].options.body.get('mode'), 'verbatim');
  assert.equal(sarvam.calls[0].options.body.get('language_code'), 'en-IN');
});

test('without a key the app runs and says why voice is unavailable', async () => {
  await withServer({ apiKey: '' }, async (base) => {
    assert.deepEqual(await (await fetch(`${base}/api/status`)).json(), { speechAvailable: false });
    const { status, body } = await transcribe(base, tone(2));
    assert.equal(status, 503);
    assert.equal(body.error.code, 'no_api_key');
  });
});

test('silent and over-long recordings are rejected before reaching Sarvam', async () => {
  const sarvam = fakeSarvam([{ body: { transcript: 'x' } }]);
  await withServer({ fetchImpl: sarvam.fetchImpl }, async (base) => {
    assert.equal((await transcribe(base, new Int16Array(RATE * 2))).body.error.code, 'no_speech');
    assert.equal((await transcribe(base, tone(35), 'sentence')).body.error.code, 'too_long');
    assert.equal((await transcribe(base, tone(2), 'translate')).body.error.code, 'bad_request');
  });
  assert.equal(sarvam.calls.length, 0);
});

test('API and network failures return errors, never a transcript', async () => {
  const cases = [
    [{ status: 403, body: { error: { code: 'invalid_api_key_error' } } }, 'speech_key_rejected'],
    [{ status: 429, body: {} }, 'speech_busy'],
    [{ status: 500, body: {} }, 'speech_unavailable'],
    [new Error('offline'), 'speech_unreachable'],
    [{ body: { transcript: '  ' } }, 'no_speech'],
  ];
  for (const [reply, code] of cases) {
    await withServer({ fetchImpl: fakeSarvam([reply]).fetchImpl }, async (base) => {
      const { body } = await transcribe(base, tone(2));
      assert.equal(body.error.code, code);
      assert.equal(body.transcript, undefined);
    });
  }
});

test('her language decides how speech is transcribed; sentences stay English', async () => {
  const sarvam = fakeSarvam([{ body: { transcript: 'x y' } }]);
  await withServer({ fetchImpl: sarvam.fetchImpl }, async (base) => {
    for (const [kind, lang] of [['explanation', 'en'], ['command', 'hi'], ['sentence', 'hi']]) {
      const form = new FormData();
      form.append('kind', kind);
      form.append('lang', lang);
      form.append('audio', new Blob([encodeWav(tone(2), RATE)]), 'speech.wav');
      await fetch(`${base}/api/transcribe`, { method: 'POST', body: form });
    }
  });
  const sent = sarvam.calls.map((c) => `${c.options.body.get('mode')} ${c.options.body.get('language_code')}`);
  assert.deepEqual(sent, ['verbatim en-IN', 'translit hi-IN', 'verbatim en-IN']);
});

test('question list never exposes key points', async () => {
  await withServer({}, async (base) => {
    const { questions } = await (await fetch(`${base}/api/questions`)).json();
    // Every class and subject has at least one practice question.
    for (const grade of [8, 9, 10]) {
      for (const subject of ['Science', 'Social Science']) {
        assert.ok(questions.some((q) => q.class === grade && q.subject === subject), `${grade} ${subject}`);
      }
    }
    for (const q of questions) {
      assert.equal(q.key_points, undefined);
      assert.equal(q.source, undefined);
      assert.equal(q.teacher_verified, false);
    }
  });
});
