import test from 'node:test';
import assert from 'node:assert/strict';
import { coachSpeech, extractProfile, FOLLOW_UP } from '../server/coach.js';
import { parseChoice, parseTalkCommand } from '../web/src/commands.js';

/** A stand-in model that answers each request with the next content. */
const model = (...contents) => {
  let call = 0;
  return async () => new Response(JSON.stringify({ choices: [{ message: { content: contents[call++] } }] }), { status: 200 });
};

test('an introduction fills only what was said', async () => {
  const text = 'hi i am asha, class 9, from Maharashtra, CBSE board';
  const heard = await extractProfile({ text, apiKey: 'k', fetchImpl: model('{"name":"asha","class":9,"state":"Maharashtra","board":"CBSE"}') });
  assert.deepEqual(heard, { name: 'Asha', classNumber: 9, state: 'Maharashtra', board: 'CBSE' });
  const invented = await extractProfile({ text, apiKey: 'k', fetchImpl: model('{"name":"Priya","class":12,"board":"Oxford"}') });
  assert.deepEqual(invented, { name: null, classNumber: null, state: null, board: null });
});

test('coach feedback keeps only checked model output', async () => {
  const text = 'um my village is small and i like the river';
  const good = '{"on_topic":true,"gave_reason":false,"gave_example":"yes","quote":"i like the river","question":"What do you do near the river?"}';
  const result = await coachSpeech({ topic: 'My village', text, lang: 'en', apiKey: 'k', fetchImpl: model(good, '{"type":"none"}') });
  assert.equal(result.words, 10);
  assert.equal(result.fillers, 1);
  assert.deepEqual([result.onTopic, result.gaveReason, result.gaveExample], [true, false, false]);
  assert.equal(result.quote, 'i like the river');
  assert.equal(result.question, 'What do you do near the river?');
  const bad = '{"quote":"My village is beautiful","question":"Say: My village is beautiful."}';
  const checked = await coachSpeech({ topic: 'My village', text, lang: 'en', apiKey: 'k', fetchImpl: model(bad, '{"type":"none"}') });
  assert.equal(checked.quote, null);
  assert.equal(checked.question, FOLLOW_UP.en);
});

test('speaking practice commands', () => {
  assert.deepEqual(parseChoice('Speaking practice.'), { talk: true });
  assert.deepEqual(parseChoice('Science'), { subject: 'Science' });
  assert.deepEqual(parseTalkCommand('New topic'), { type: 'topic' });
  assert.deepEqual(parseTalkCommand('Dobara'), { type: 'again' });
  assert.deepEqual(parseTalkCommand('Two minutes'), { type: 'minutes', minutes: 2 });
  assert.deepEqual(parseTalkCommand('Do minute'), { type: 'minutes', minutes: 2 });
  assert.deepEqual(parseTalkCommand('ek minute'), { type: 'minutes', minutes: 1 });
  assert.equal(parseTalkCommand('hello'), null);
});
