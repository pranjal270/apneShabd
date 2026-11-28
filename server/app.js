import express from 'express';
import multer from 'multer';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { encodeWav, hasSound, parseWav, splitAtQuietPoints, WavError } from './wav.js';
import { SpeechError, transcribeChunk } from './sarvam.js';
import { loadQuestions, publicQuestion } from './questions.js';

// The client says what it is recording; the server decides the speech settings.
const KINDS = {
  explanation: { mode: 'translit', languageCode: 'hi-IN', maxSec: 90 },
  sentence: { mode: 'verbatim', languageCode: 'en-IN', maxSec: 30 },
};
// 90 s of 16 kHz 16-bit mono is under 3 MB.
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const NO_SPEECH = 'Awaaz sunai nahi di. Shaant jagah par mic ke paas dobara boliye.';

export function createApp({ apiKey, questionsPath, staticDir, fetchImpl }) {
  const app = express();
  app.disable('x-powered-by');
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

  app.post('/api/transcribe', upload.single('audio'), async (req, res) => {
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
      if (!hasSound(samples, sampleRate)) {
        throw new SpeechError('no_speech', 422, NO_SPEECH);
      }

      const parts = [];
      const chunks = splitAtQuietPoints(samples, sampleRate).filter((chunk) => hasSound(chunk, sampleRate));
      // In order and one at a time, to stay within the account's rate limit.
      for (const chunk of chunks) {
        const wav = encodeWav(chunk, sampleRate);
        try {
          parts.push((await transcribeChunk({ wav, ...kind, apiKey, fetchImpl })).trim());
        } finally {
          wav.fill(0);
        }
      }
      // Joined exactly as returned: no correction, translation or rewriting.
      const transcript = parts.filter(Boolean).join(' ');
      if (!transcript) throw new SpeechError('no_speech', 422, NO_SPEECH);

      res.json({ transcript, mode: kind.mode, durationSec: Math.round(durationSec * 10) / 10, chunks: chunks.length });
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
