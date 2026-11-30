import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { splitIntoCards } from '../server/cards.js';
import { FALLBACK_QUESTION, revealsAnswer } from '../server/gaps.js';
import { applyCardCommand, asksForAnswer, parseCardCommand, parseChoice, parseNumber, parseYesNo } from '../web/src/commands.js';

const questionsPath = fileURLToPath(new URL('../data/questions.json', import.meta.url));

test('every card is an unchanged slice of her text and no words are lost', () => {
  const source =
    'Dekhiye, jab floor geela hota hai to pair slip ho jata hai.\nHaan. Iska reason friction hai. ' +
    'paani ek layer bana deta hai '.repeat(4) + 'isliye friction kam ho jata hai aur hum gir jate hain';
  const cards = splitIntoCards(source);
  assert.ok(cards.length >= 3);
  for (const card of cards) assert.equal(source.slice(card.start, card.end), card.text);
  assert.equal(cards.map((c) => c.text).join(' ').split(/\s+/).join(' '), source.split(/\s+/).join(' '));
  assert.deepEqual(splitIntoCards('water make floor slippery').map((c) => c.text), ['water make floor slippery']);
  assert.deepEqual(splitIntoCards('  ...  '), []);
});

test('spoken yes, no and numbers; unclear input is not guessed', () => {
  assert.equal(parseYesNo('Haan.'), true);
  assert.equal(parseYesNo('haan sahi hai'), true);
  assert.equal(parseYesNo('sahi nahi hai'), false);
  assert.equal(parseYesNo('Dobara.'), false);
  assert.equal(parseYesNo('paani'), null);
  assert.equal(parseNumber('Number ek.'), 1);
  assert.equal(parseNumber('2'), 2);
  assert.equal(parseNumber('ek ya do'), null);
});

test('spoken question choice', () => {
  assert.deepEqual(parseChoice('Class nau, science.'), { classNumber: 9, subject: 'Science' });
  assert.deepEqual(parseChoice('class 10th social science'), { classNumber: 10, subject: 'Social Science' });
  assert.deepEqual(parseChoice('Apna sawaal'), { ownQuestion: true });
  assert.equal(parseChoice('hello'), null);
});

test('spoken card commands', () => {
  const parse = (text) => parseCardCommand(text, 4);
  assert.deepEqual(parse('Card do hata do.'), { type: 'remove', card: 2 });
  assert.deepEqual(parse('card 3 ko delete karo'), { type: 'remove', card: 3 });
  assert.deepEqual(parse('Card teen ko pehle rakho'), { type: 'move', from: 3, to: 1 });
  assert.deepEqual(parse('card 4 ko card 2 se pehle'), { type: 'move', from: 4, to: 2 });
  assert.deepEqual(parse('card 1 ko card 3 ke baad rakh do'), { type: 'move', from: 1, to: 3 });
  assert.deepEqual(parse('card 2 ko neeche karo'), { type: 'move', from: 2, to: 3 });
  assert.deepEqual(parse('card 1 ko last mein'), { type: 'move', from: 1, to: 4 });
  assert.deepEqual(parse('Undo'), { type: 'undo' });
  // Seen from real speech-to-text.
  assert.deepEqual(parse('Andu.'), { type: 'undo' });
  assert.equal(parse('Kaat do, hata do.'), null);
  assert.deepEqual(parse('card do hata do'), { type: 'remove', card: 2 });
  assert.deepEqual(parseChoice('Class art science.'), { classNumber: 8, subject: 'Science' });
  assert.deepEqual(parse('aage badho'), { type: 'check' });
  assert.deepEqual(parse('answer likh do'), { type: 'refuse' });
  assert.equal(parse('card 9 hatao'), null);
  assert.equal(parse('card 2'), null);
  assert.deepEqual(applyCardCommand(['a', 'b', 'c'], { type: 'move', from: 3, to: 1 }), ['c', 'a', 'b']);
});

test('requests for the answer are recognised; explanations are not', () => {
  for (const text of ['Answer likh do', 'mujhe jawab bata do', 'write the answer', 'aap hi likh do']) {
    assert.equal(asksForAnswer(text), true, text);
  }
  assert.equal(asksForAnswer('paani se friction kam ho jata hai'), false);
});

test('leak filter blocks unseen key-point words only', () => {
  const points = ['Water forms a thin layer between the foot and the floor.'];
  assert.equal(revealsAnswer('Kya paani koi layer banata hai?', points, 'floor slippery'), true);
  assert.equal(revealsAnswer('Floor par paani ho to pair ke saath kya hota hai?', points, 'floor slippery'), false);
});

function fakeChat(contents) {
  const requests = [];
  const fetchImpl = async (url, options) => {
    requests.push(JSON.parse(options.body));
    const content = contents[Math.min(requests.length - 1, contents.length - 1)];
    return new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });
  };
  return { requests, fetchImpl };
}

async function check(contents, data, apiKey = 'test-key') {
  const chat = fakeChat(contents);
  const server = createApp({ apiKey, questionsPath, fetchImpl: chat.fetchImpl }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    return { status: response.status, body: await response.json(), requests: chat.requests };
  } finally {
    server.close();
  }
}

const bank = { questionId: 'sample-sci-8-friction', cards: ['floor geela ho to pair fisalta hai'], asked: {} };

test('a guiding question that leaks the answer is replaced', async () => {
  const leak = '{"question":"Kya water ek thin layer banata hai?"}';
  const { body } = await check(['{"covered":[]}', leak, leak], bank);
  assert.equal(body.next.question, FALLBACK_QUESTION);
  assert.doesNotMatch(JSON.stringify(body), /layer|opposes|key_points/);
});

test('non-question model output never reaches the screen', async () => {
  const answer = '{"question":"Paani friction ghata deta hai."}';
  const { body } = await check(['{"covered":[]}', answer, answer], bank);
  assert.equal(body.next.question, FALLBACK_QUESTION);
});

test('two asks per point, then the teacher', async () => {
  const covered = '{"points":[{"n":3,"quote":"pair fisalta hai"},{"n":1,"quote":"words she never said"}]}';
  const done = await check([covered], { ...bank, asked: { p1: 2, p2: 2 } });
  assert.deepEqual([done.body.next, done.body.teacher, done.body.verified], [null, true, false]);
  assert.equal(done.requests.length, 1);
});

test('own question: only card-quoting wording, never model text', async () => {
  const data = { ownQuestion: 'Rain kaise hoti hai?', cards: ['paani upar jata hai', 'phir woh hota hai'], asked: {} };
  const { body } = await check(['{"unclear":[2],"note":"The answer is evaporation"}'], data);
  assert.equal(body.contentChecked, false);
  assert.match(body.next.question, /“phir woh hota hai”/);
  assert.doesNotMatch(JSON.stringify(body), /evaporation/);
});

test('check without a key or with a broken model reply returns an error', async () => {
  assert.equal((await check(['{}'], bank, '')).body.error.code, 'no_api_key');
  assert.equal((await check(['sorry'], bank)).body.error.code, 'ai_bad_response');
});
