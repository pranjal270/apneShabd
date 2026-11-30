import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { limitsFromEnv } from './limits.js';

const root = new URL('..', import.meta.url);
const port = Number(process.env.PORT) || 3000;
const apiKey = (process.env.SARVAM_API_KEY ?? '').trim();

const app = createApp({
  apiKey,
  questionsPath: fileURLToPath(new URL('data/questions.json', root)),
  staticDir: fileURLToPath(new URL('dist', root)),
  limits: limitsFromEnv(process.env),
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
});

const server = app.listen(port, '0.0.0.0', (error) => {
  if (error) throw error;
  console.log(`Apne Shabd listening on port ${port}`);
  if (!apiKey) console.log('SARVAM_API_KEY is not set: the app runs, but speech-to-text is unavailable.');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
