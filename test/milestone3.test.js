import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { GRAMMAR_HINTS, NO_MISTAKE } from '../server/english.js';
import { asksForAnswer, parseCardCommand, parseEnglishCommand, parseYesNo } from '../web/src/commands.js';

const questionsPath = fileURLToPath(new URL('../data/questions.json', import.meta.url));

/** Posts to a route while the model answers with `content`. */
async function post(path, data, content, apiKey = 'test-key') {
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push({ url, body: JSON.parse(options.body) });
    const reply = url.endsWith('text-to-speech')
      ? { audios: [Buffer.from('RIFFfake').toString('base64')] }
      : { choices: [{ message: { content } }] };
    return new Response(JSON.stringify(reply), { status: 200 });
  };
  const server = createApp({ apiKey, questionsPath, fetchImpl }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const isAudio = response.headers.get('content-type').startsWith('audio/');
    const body = isAudio ? Buffer.from(await response.arrayBuffer()) : await response.json();
    return { status: response.status, body, requests };
  } finally {
    server.close();
  }
}

test('word help returns one word and nothing else', async () => {
  const ok = await post('/api/word', { phrase: 'paani' }, '{"word":"water","sentence":"Water makes the floor slippery."}');
  assert.deepEqual(ok.body, { word: 'water' });
  for (const bad of ['{"word":"Water makes floor slippery"}', '{"word":""}', '{"sentence":"x"}']) {
    assert.equal((await post('/api/word', { phrase: 'paani' }, bad)).body.error.code, 'no_word');
  }
});

test('word help refuses long phrases without calling the model', async () => {
  const long = await post('/api/word', { phrase: 'paani se floor slippery ho jata hai' }, '{"word":"x"}');
  assert.equal(long.status, 400);
  assert.equal(long.requests.length, 0);
});

test('grammar help is fixed wording; a corrected sentence cannot get through', async () => {
  const sentence = 'water make floor slippery';
  const model = '{"type":"verb_agreement","near":"water make","corrected":"Water makes the floor slippery."}';
  const { body } = await post('/api/grammar', { sentence }, model);
  assert.deepEqual(body, { found: true, near: 'water make', hint: GRAMMAR_HINTS.hi.verb_agreement });

  const invented = await post('/api/grammar', { sentence }, '{"type":"article","near":"makes the floor"}');
  assert.equal(invented.body.near, null);
  const whole = await post('/api/grammar', { sentence }, `{"type":"article","near":"${sentence}"}`);
  assert.equal(whole.body.near, null);
  assert.equal((await post('/api/grammar', { sentence }, '{"type":"none"}')).body.hint, NO_MISTAKE.hi);
  const other = await post('/api/grammar', { sentence }, '{"type":"Water makes the floor slippery."}');
  assert.equal(other.body.error.code, 'ai_bad_response');
});

test('compare returns only valid card numbers', async () => {
  const pairs = [{ card: 'a b', sentence: 'c d' }, { card: 'e f', sentence: 'g h' }];
  const { body } = await post('/api/compare', { pairs }, '{"differs":[2,2,9,"x"],"fix":"text"}');
  assert.deepEqual(body, { differs: [2] });
});

test('read-aloud sends her text unchanged and returns audio', async () => {
  const text = 'water make floor slippery';
  const { body, requests } = await post('/api/speak', { text }, '');
  assert.equal(body.toString(), 'RIFFfake');
  assert.equal(requests[0].body.text, text);
  assert.equal(requests[0].body.language_code, 'en-IN');
});

test('English routes explain a missing key', async () => {
  for (const [path, data] of [['/api/word', { phrase: 'paani' }], ['/api/speak', { text: 'hi' }]]) {
    assert.equal((await post(path, data, '', '')).body.error.code, 'no_api_key');
  }
});

test('English-language commands', () => {
  assert.deepEqual(parseCardCommand('Move card 3 to the top.', 4), { type: 'move', from: 3, to: 1 });
  assert.deepEqual(parseCardCommand('Move card one to the bottom', 4), { type: 'move', from: 1, to: 4 });
  assert.deepEqual(parseCardCommand('Move card 4 before card 2', 4), { type: 'move', from: 4, to: 2 });
  assert.deepEqual(parseCardCommand('Remove card two.', 4), { type: 'remove', card: 2 });
  assert.deepEqual(parseCardCommand('Ask me.', 4), { type: 'check' });
  assert.deepEqual(parseCardCommand('English', 4), { type: 'english' });
  assert.deepEqual(parseEnglishCommand('What is the word for paani?'), { type: 'word', phrase: 'paani' });
  assert.deepEqual(parseEnglishCommand('Listen.'), { type: 'speak' });
  assert.deepEqual(parseEnglishCommand('Back to ideas'), { type: 'cards' });
  for (const text of ['write the answer', 'translate it', 'make a sentence for me']) {
    assert.deepEqual(parseEnglishCommand(text), { type: 'refuse' }, text);
  }
  assert.equal(parseYesNo('Yes, that is right.'), true);
  assert.equal(parseYesNo('No, record again.'), false);
  assert.equal(parseYesNo('That is not right.'), false);
});

test('spoken commands in the English stage', () => {
  assert.deepEqual(parseEnglishCommand('Paani ko English mein kya kehte hain?'), { type: 'word', phrase: 'paani' });
  assert.deepEqual(parseEnglishCommand('word fisalna'), { type: 'word', phrase: 'fisalna' });
  assert.deepEqual(parseEnglishCommand('grammar hint do'), { type: 'grammar' });
  assert.deepEqual(parseEnglishCommand('Agla.'), { type: 'next' });
  assert.deepEqual(parseEnglishCommand('pichla'), { type: 'previous' });
  assert.deepEqual(parseEnglishCommand('Sunao.'), { type: 'speak' });
  assert.deepEqual(parseEnglishCommand('compare karo'), { type: 'compare' });
  assert.deepEqual(parseEnglishCommand('cards'), { type: 'cards' });
  assert.deepEqual(parseCardCommand('English', 3), { type: 'english' });
  for (const text of ['answer likh do', 'sentence bana do', 'isko English mein translate kar do']) {
    assert.deepEqual(parseEnglishCommand(text), { type: 'refuse' }, text);
  }
  assert.equal(parseEnglishCommand('hello'), null);
  assert.equal(asksForAnswer('Friction ek force hai jo motion ko rokta hai'), false);
});
