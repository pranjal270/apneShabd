import express from 'express';
import multer from 'multer';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWav, hasSound, parseWav, splitAtQuietPoints, WavError } from './wav.js';
import { SpeechError, transcribeChunk } from './sarvam.js';
import { loadQuestions, publicQuestion } from './questions.js';
import { splitIntoCards } from './cards.js';
import { checkBankAnswer, checkOwnAnswer } from './gaps.js';
import { compareMeaning, grammarHint, wordHelp } from './english.js';
import { speak, TTS_MAX_CHARS } from './tts.js';
import { createLimiter } from './limits.js';
import { coachSpeech, extractProfile } from './coach.js';

const MAX_TEXT = 4000;
const isText = (value, max = MAX_TEXT) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

// The client says what it is recording and her language; the server decides the speech settings.
const HINGLISH = { mode: 'translit', languageCode: 'hi-IN' };
const ENGLISH = { mode: 'verbatim', languageCode: 'en-IN' };
const KINDS = {
  explanation: { maxSec: 90, speech: { hi: HINGLISH, en: ENGLISH } },
  // The answer is in English whichever language she chose.
  sentence: { maxSec: 30, speech: { hi: ENGLISH, en: ENGLISH } },
  // Her own homework question, spoken.
  question: { maxSec: 30, speech: { hi: HINGLISH, en: ENGLISH } },
  // A spoken introduction that fills the sign-up form.
  intro: { maxSec: 30, speech: { hi: HINGLISH, en: ENGLISH } },
  // Speaking practice is in English.
  talk: { maxSec: 120, speech: { hi: ENGLISH, en: ENGLISH } },
  // Short spoken choices and commands ("haan", "card do hatao").
  command: { maxSec: 12, minSoundFrames: 5, speech: { hi: HINGLISH, en: ENGLISH } },
};
const languageOf = (value) => (value === 'en' ? 'en' : 'hi');
// 120 s of 16 kHz 16-bit mono is under 4 MB.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const NO_SPEECH = 'Awaaz sunai nahi di. Shaant jagah par mic ke paas dobara boliye.';

export function createApp({ apiKey, questionsPath, staticDir, fetchImpl, limits, trustProxy = 0 }) {
  const app = express();
  app.disable('x-powered-by');
  // Behind a reverse proxy, the visitor's address comes from X-Forwarded-For.
  if (trustProxy) app.set('trust proxy', trustProxy);
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'no-referrer');
    next();
  });

  // Audio is held in memory only and wiped once the request is done.
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 4 },
  });

  app.get('/api/health', (req, res) => res.json({ ok: true }));

  app.get('/api/status', (req, res) => res.json({ speechAvailable: Boolean(apiKey) }));

  app.get('/api/questions', async (req, res) => {
    try {
      const questions = await loadQuestions(questionsPath);
      res.json({ questions: questions.map(publicQuestion) });
    } catch (error) {
      console.error(`Question bank could not be read: ${error.message}`);
      res.status(500).json({ error: { code: 'question_bank', message: 'Question bank padh nahi paye.' } });
    }
  });

  // Only routes that call Sarvam are limited. Without a key nothing is spent.
  const limiter = createLimiter(limits);
  const limit = (req, res, next) => (apiKey ? limiter(req, res, next) : next());

  app.post('/api/transcribe', limit, upload.single('audio'), async (req, res) => {
    const audio = req.file?.buffer;
    try {
      const kind = Object.hasOwn(KINDS, req.body?.kind) ? KINDS[req.body.kind] : null;
      if (!kind || !audio) {
        throw new SpeechError('bad_request', 400, 'Recording ya uska type missing hai.');
      }
      if (!apiKey) {
        throw new SpeechError('no_api_key', 503, 'Voice features ke liye SARVAM_API_KEY set karna zaroori hai.');
      }
      const { samples, sampleRate } = parseWav(audio);
      const durationSec = samples.length / sampleRate;
      // One second of slack: browsers stop a recording slightly late.
      if (durationSec > kind.maxSec + 1) {
        throw new SpeechError('too_long', 413, `Recording ${kind.maxSec} second se lambi hai.`);
      }
      if (!hasSound(samples, sampleRate, kind.minSoundFrames)) {
        throw new SpeechError('no_speech', 422, NO_SPEECH);
      }

      const speech = kind.speech[languageOf(req.body.lang)];
      const parts = [];
      const chunks = splitAtQuietPoints(samples, sampleRate).filter((chunk) => hasSound(chunk, sampleRate, kind.minSoundFrames));
      // In order and one at a time, to stay within the account's rate limit.
      for (const chunk of chunks) {
        const wav = encodeWav(chunk, sampleRate);
        try {
          parts.push((await transcribeChunk({ wav, ...speech, apiKey, fetchImpl })).trim());
        } finally {
          wav.fill(0);
        }
      }
      // Joined exactly as returned: no correction, translation or rewriting.
      const transcript = parts.filter(Boolean).join(' ');
      if (!transcript) throw new SpeechError('no_speech', 422, NO_SPEECH);

      res.json({ transcript, mode: speech.mode, durationSec: Math.round(durationSec * 10) / 10, chunks: chunks.length });
    } catch (error) {
      if (error instanceof SpeechError) {
        res.status(error.status).json({ error: { code: error.code, message: error.message } });
      } else if (error instanceof WavError) {
        res.status(400).json({ error: { code: 'bad_audio', message: 'Recording padhi nahi ja saki. Dobara record karein.' } });
      } else {
        console.error(`Transcription failed: ${error.message}`);
        res.status(500).json({ error: { code: 'server_error', message: 'Kuch gadbad ho gayi. Retry karein.' } });
      }
    } finally {
      audio?.fill(0);
    }
  });

  const json = express.json({ limit: '64kb' });

  app.post('/api/cards', json, (req, res) => {
    const text = req.body?.text;
    if (!isText(text)) {
      return res.status(400).json({ error: { code: 'bad_request', message: 'Text missing hai ya bahut lamba hai.' } });
    }
    return res.json({ cards: splitIntoCards(text) });
  });

  // Asks one guiding question. The response never contains key points or an answer.
  app.post('/api/check', limit, json, async (req, res) => {
    const { questionId, ownQuestion, cards } = req.body ?? {};
    const asked = req.body?.asked && typeof req.body.asked === 'object' ? req.body.asked : {};
    const lang = languageOf(req.body?.lang);
    try {
      const validCards = Array.isArray(cards) && cards.length > 0 && cards.length <= 40 && cards.every((c) => isText(c, 1000));
      if (!validCards || (!isText(questionId, 200) && !isText(ownQuestion, 600))) {
        throw new SpeechError('bad_request', 400, 'Sawaal ya cards missing hain.');
      }
      if (!apiKey) {
        throw new SpeechError('no_api_key', 503, 'Guiding sawaal ke liye SARVAM_API_KEY set karna zaroori hai.');
      }
      if (questionId) {
        const question = (await loadQuestions(questionsPath)).find((q) => q.id === questionId);
        if (!question) throw new SpeechError('unknown_question', 404, 'Yeh sawaal ab question bank mein nahi hai.');
        const result = await checkBankAnswer({ question, cards, asked, lang, apiKey, fetchImpl });
        return res.json({ ...result, contentChecked: true, verified: question.teacher_verified });
      }
      const result = await checkOwnAnswer({ question: ownQuestion, cards, asked, lang, apiKey, fetchImpl });
      return res.json({ ...result, contentChecked: false });
    } catch (error) {
      if (error instanceof SpeechError) {
        return res.status(error.status).json({ error: { code: error.code, message: error.message } });
      }
      console.error(`Check failed: ${error.message}`);
      return res.status(500).json({ error: { code: 'server_error', message: 'Kuch gadbad ho gayi. Retry karein.' } });
    }
  });

  // The English stage: each route validates its input, needs a key, and returns only checked output.
  function aiRoute(path, isValid, handle) {
    app.post(path, limit, json, async (req, res) => {
      try {
        if (!isValid(req.body ?? {})) throw new SpeechError('bad_request', 400, 'Input missing hai ya bahut lamba hai.');
        if (!apiKey) throw new SpeechError('no_api_key', 503, 'Is feature ke liye SARVAM_API_KEY set karna zaroori hai.');
        await handle(req.body, res);
      } catch (error) {
        if (error instanceof SpeechError) {
          return res.status(error.status).json({ error: { code: error.code, message: error.message } });
        }
        console.error(`${path} failed: ${error.message}`);
        return res.status(500).json({ error: { code: 'server_error', message: 'Kuch gadbad ho gayi. Retry karein.' } });
      }
      return undefined;
    });
  }

  aiRoute(
    '/api/word',
    ({ phrase }) => isText(phrase, 60) && phrase.trim().split(/\s+/).length <= 4,
    async ({ phrase }, res) => res.json({ word: await wordHelp({ phrase, apiKey, fetchImpl }) }),
  );

  aiRoute(
    '/api/grammar',
    ({ sentence }) => isText(sentence, 600),
    async ({ sentence, lang }, res) => res.json(await grammarHint({ sentence, lang: languageOf(lang), apiKey, fetchImpl })),
  );

  aiRoute(
    '/api/compare',
    ({ pairs }) =>
      Array.isArray(pairs) && pairs.length > 0 && pairs.length <= 40 &&
      pairs.every((p) => isText(p?.card, 1000) && isText(p?.sentence, 600)),
    async ({ pairs }, res) => res.json({ differs: await compareMeaning({ pairs, apiKey, fetchImpl }) }),
  );

  aiRoute(
    '/api/profile',
    ({ text }) => isText(text, 600),
    async ({ text }, res) => res.json(await extractProfile({ text, apiKey, fetchImpl })),
  );

  aiRoute(
    '/api/coach',
    ({ topic, text }) => isText(topic, 200) && isText(text),
    async ({ topic, text, lang }, res) =>
      res.json(await coachSpeech({ topic, text, lang: languageOf(lang), apiKey, fetchImpl })),
  );

  aiRoute(
    '/api/speak',
    ({ text }) => isText(text, TTS_MAX_CHARS),
    async ({ text }, res) => res.type('audio/wav').send(await speak({ text, apiKey, fetchImpl })),
  );

  app.use('/api', (req, res) => res.status(404).json({ error: { code: 'not_found', message: 'Not found' } }));

  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir));
  }

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof multer.MulterError) {
      return res.status(413).json({ error: { code: 'too_large', message: 'Recording bahut badi hai.' } });
    }
    console.error(`Request failed: ${error.message}`);
    return res.status(400).json({ error: { code: 'bad_request', message: 'Request samajh nahi aayi.' } });
  });

  return app;
}
