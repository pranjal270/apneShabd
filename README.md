# Apne Shabd

Helps a Class 8-10 student who can explain an idea in Hinglish build her own answer in English.
The app does not write, complete or rewrite the answer.

Built for the India Runs on Voice hackathon.

## What works

1. Choose class, subject and question by voice, or speak your own homework question and confirm it.
2. Explain in Hinglish (up to 90 s), read the transcript and say "haan" or "nahi".
3. Idea cards: your explanation split into numbered cards, using only your words.
4. One guiding question at a time. Your spoken reply is added as new cards.
   - Bank questions are compared with hidden key points; at most two asks per point, then
     "Teacher se discuss karein". Unverified content is labelled.
   - Your own question: only unclear cards are asked about, with "Content check nahi hua. Teacher se
     confirm karein."
5. Reorder or remove cards by voice, with undo; removal asks for confirmation.
6. Say an English sentence for each card. The confirmed transcript is saved as heard.
   - Word help returns one English word for a Hinglish word or short phrase.
   - Grammar help gives one hint about one mistake, never a corrected sentence.
7. "Answer likh do" or "sentence bana do" is refused with a question back.
8. See each Hinglish card beside your English sentence, ask which meanings seem different, and hear
   your English answer read aloud. Recording is blocked while the app is speaking.

Tap and typing controls appear after two failed voice attempts, or when voice is unavailable.

## Run

Needs Docker with Docker Compose.

```sh
docker compose up
```

Open <http://localhost:8000>. The app starts without any configuration. To use voice, copy
`.env.example` to `.env`, fill in `SARVAM_API_KEY`, and run `docker compose up` again. After changing
code, run `docker compose up --build`.

| Variable | Default | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | empty | Sarvam AI key, used only by the server. Needed for all voice and AI features. |
| `APP_PORT` | `8000` | Port on your computer. |

Without a key you can still choose a question and type an explanation to get idea cards.
The microphone works on `localhost`. Any other host needs HTTPS.

## Voice commands

| Where | Say |
|---|---|
| Choosing | "Class nine, science", "Number ek", "Apna sawaal" |
| Confirming | "Haan", "Nahi", "Dobara" |
| Cards | "Card teen ko pehle rakho", "Card ek ko neeche karo", "Card 4 ko card 2 se pehle", "Card do hata do", "Undo", "Aage" (guiding question), "English" (start the answer) |
| English | "Paani ko English mein kya kehte hain", "Grammar hint", "Agla", "Pichla", "Compare", "Sunao", "Cards" |

Commands are matched by fixed rules. Anything unclear is rejected so you can say it again.

## Services used

| Sarvam AI service | Use |
|---|---|
| Speech-to-text `saaras:v4`, `translit` | Explanation, own question and commands, in Latin script |
| Chat `gemma4` (hosted by Sarvam) | Checking which key points were said, guiding questions, unclear cards, word help, grammar hints, meaning comparison |
| Text-to-speech `bulbul:v3`, `en-IN` | Reading your English answer aloud |

## How "your words only" is enforced (on the server)

- Cards are cut from the transcript by punctuation and joining words. No model is involved.
- A key point counts as said only if the model ties it to one of your cards.
- For bank questions, model text is shown only if it is a short question that avoids the key points'
  unused English words. Otherwise, after one retry, a fixed question is shown.
- For your own question, the model only picks a card. The question wording is fixed and quotes you.
- Word help is shown only if the reply is a single word, for a phrase of at most four words.
- For grammar help the model only picks a mistake type and up to three of your words. The hint text is
  fixed.
- Comparison returns card numbers only. Your English answer is your confirmed sentences joined in card
  order.

## Audio and privacy

- The browser converts each recording to 16 kHz mono WAV and sends it to this app's server, which
  sends it to Sarvam AI. Card, question and sentence text is also sent to Sarvam AI for guiding questions, help, comparison and
  read-aloud.
- The server keeps audio in memory only and wipes it after the request.
- If a request fails, the browser holds the recording in memory for Retry, until it succeeds, a new
  recording starts, or the session is cleared.
- Text is stored in the browser's local storage. Clear Session removes it.

## Limits

- The key-point check is a language model's judgement and can be wrong in both directions. It is not a
  mark or a verification of correctness.
- Grammar hints and meaning comparison are model judgements and can be wrong. Pronunciation is not
  scored.
- Word help can be asked repeatedly; it still never returns more than one word at a time.
- The leak filter checks English words only. A guiding question could still hint too strongly, for
  example with a Hindi equivalent.
- Sarvam accepts up to 30 s per request, so longer explanations are cut at quiet points and the
  transcripts joined. A word can be affected if there is no pause near a cut.
- Silence detection is a simple volume threshold. Loud background noise is not detected as such.
- Transcripts can be wrong, which is why each one needs confirmation. `verbatim` mode can change
  written form: in a test with synthetic speech, "don't" came back as "do not".
- Voice has been tested with synthetic speech only.

## Question bank

`data/questions.json` is a list of entries with `id`, `board`, `class` (8-10), `subject`
(`Science` or `Social Science`), `chapter`, `question`, `key_points`, `source` and
`teacher_verified`. Edit the file to add questions; no code change or rebuild is needed.
Invalid entries are skipped and reported in the server log. The included entries are unverified
samples ("Sample Board"): Class 8 and 10 Science, and Class 9 Social Science.

## Development

```sh
npm install
npm test
npm run build
npm start        # http://localhost:3000
```

`node --env-file=.env scripts/sarvam-hello.mjs` checks that your key works.
Tests replace Sarvam calls with stand-ins; they do not measure real transcription or model quality.
