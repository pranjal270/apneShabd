// One chat completion call to check the Sarvam setup.
// Run from the project folder: node --env-file=.env scripts/sarvam-hello.mjs
import { SarvamAIClient } from 'sarvamai';

if (!process.env.SARVAM_API_KEY) {
  console.error('SARVAM_API_KEY is not set. Add it to .env.');
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey: process.env.SARVAM_API_KEY });

try {
  const response = await client.chat.completions({
    model: 'sarvam-105b-conversations',
    messages: [{ role: 'user', content: 'Say hello in one short Hinglish sentence.' }],
  });
  console.log(response.choices[0].message.content);
} catch (error) {
  console.error(`Sarvam request failed: ${error.statusCode ?? ''} ${error.body?.error?.code ?? error.name}`);
  process.exit(1);
}
