# Apne Shabd

Helps a Class 8-10 student who can explain an idea in Hinglish build her own answer in English.
The app does not write, complete or rewrite the answer.

Built for the India Runs on Voice hackathon.

## Status: milestone 2 of 4

Working now:

1. Choose class, subject and question by voice, or speak your own homework question and confirm it.
2. Explain in Hinglish (up to 90 s), read the transcript and say "haan" or "nahi".
3. Idea cards: your explanation split into numbered cards, using only your words.
4. One guiding question at a time. Your spoken reply is added as new cards.
   - Bank questions are compared with hidden key points; at most two asks per point, then
     "Teacher se discuss karein". Unverified content is labelled.
   - Your own question: only unclear cards are asked about, with "Content check nahi hua. Teacher se
     confirm karein."
5. Reorder or remove cards by voice, with undo; removal asks for confirmation.
6. "Answer likh do" is refused with a question back.

Tap and typing controls appear after two failed voice attempts, or when voice is unavailable.

Not built yet: the English answer builder, word and grammar help, comparison and read-aloud.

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
| `SARVAM_API_KEY` | empty | Sarvam AI key, used only by the server. Needed for speech-to-text and guiding questions. |
| `APP_PORT` | `8000` | Port on your computer. |

Without a key you can still choose a question and type an explanation to get idea cards.
The microphone works on `localhost`. Any other host needs HTTPS.

## Voice commands

| Where | Say |
|---|---|
| Choosing | "Class nine, science", "Number ek", "Apna sawaal" |
| Confirming | "Haan", "Nahi", "Dobara" |
| Cards | "Card teen ko pehle rakho", "Card ek ko neeche karo", "Card 4 ko card 2 se pehle", "Card do hata do", "Undo", "Aage" (guiding question) |

Commands are matched by fixed rules. Anything unclear is rejected so you can say it again.

## Services used

| Sarvam AI service | Use |
|---|---|
| Speech-to-text `saaras:v4`, `translit` | Explanation, own question and commands, in Latin script |
| Chat `sarvam-105b` | Checking which key points were said, writing guiding questions, finding unclear cards |

## How "your words only" is enforced (on the server)

- Cards are cut from the transcript by punctuation and joining words. No model is involved.
- A key point counts as said only if the model quotes words that appear in your cards.
- For bank questions, model text is shown only if it is a short question that avoids the key points'
  unused English words. Otherwise, after one retry, a fixed question is shown.
- For your own question, the model only picks a card. The question wording is fixed and quotes you.

## Audio and privacy

- The browser converts each recording to 16 kHz mono WAV and sends it to this app's server, which
  sends it to Sarvam AI. Card and question text is also sent to Sarvam AI for guiding questions.
- The server keeps audio in memory only and wipes it after the request.
- If a request fails, the browser holds the recording in memory for Retry, until it succeeds, a new
  recording starts, or the session is cleared.
- Text is stored in the browser's local storage. Clear Session removes it.

## Limits

- The key-point check is a language model's judgement and can be wrong in both directions. It is not a
  mark or a verification of correctness.
- The leak filter checks English words only. A guiding question could still hint too strongly, for
  example with a Hindi equivalent.
- A guiding question can take several seconds (up to about 20 s seen in testing).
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
