import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { createLimiter, DEFAULT_LIMITS, limitsFromEnv } from '../server/limits.js';

const questionsPath = fileURLToPath(new URL('../data/questions.json', import.meta.url));

/** Runs the limiter once and returns 200, or the refusal code and wait. */
function hit(limiter, ip = 'a') {
  const reply = { status: 200 };
  const res = {
    set: (name, value) => (reply[name] = value),
    status(code) {
      reply.status = code;
      return { json: (body) => (reply.code = body.error.code) };
    },
  };
  limiter({ ip }, res, () => {});
  return reply;
}

test('each visitor has a minute limit and a day limit', () => {
  let time = 0;
  const limiter = createLimiter({ perMinute: 2, perDay: 3, totalPerDay: 100 }, () => time);
  assert.equal(hit(limiter).status, 200);
  assert.equal(hit(limiter).status, 200);
  assert.deepEqual(hit(limiter), { status: 429, code: 'limit_minute', 'Retry-After': '60' });
  assert.equal(hit(limiter, 'b').status, 200);
  time = 60_000;
  assert.equal(hit(limiter).status, 200);
  assert.equal(hit(limiter).code, 'limit_day');
  time = 24 * 60 * 60 * 1000;
  assert.equal(hit(limiter).status, 200);
});

test('the shared daily limit stops every visitor', () => {
  const limiter = createLimiter({ perMinute: 9, perDay: 9, totalPerDay: 2 }, () => 0);
  hit(limiter, 'a');
  hit(limiter, 'b');
  assert.equal(hit(limiter, 'c').code, 'limit_total');
});

test('bad settings fall back to the defaults', () => {
  assert.deepEqual(limitsFromEnv({}), DEFAULT_LIMITS);
  assert.deepEqual(limitsFromEnv({ LIMIT_PER_MINUTE: '5', LIMIT_PER_DAY: '-1', LIMIT_TOTAL_PER_DAY: 'x' }), { ...DEFAULT_LIMITS, perMinute: 5 });
});

test('routes that call Sarvam stop at the limit; local routes do not', async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return new Response(JSON.stringify({ choices: [{ message: { content: '{"word":"water"}' } }] }), { status: 200 });
  };
  const limits = { perMinute: 2, perDay: 50, totalPerDay: 50 };
  const server = createApp({ apiKey: 'test-key', questionsPath, fetchImpl, limits }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const post = (path, body) =>
    fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  try {
    const statuses = [];
    for (let i = 0; i < 3; i += 1) statuses.push((await post('/api/word', { phrase: 'paani' })).status);
    assert.deepEqual(statuses, [200, 200, 429]);
    assert.equal((await post('/api/speak', { text: 'hello' })).status, 429);
    assert.equal((await post('/api/transcribe', {})).status, 429);
    assert.equal((await post('/api/check', {})).status, 429);
    assert.equal((await post('/api/cards', { text: 'one idea' })).status, 200);
    assert.equal(calls, 2);
  } finally {
    server.close();
  }
});
