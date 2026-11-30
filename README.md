# Apne Shabd

Helps a Class 8-10 student who can explain an idea in Hinglish build her own answer in English.
The app does not write, complete or rewrite the answer.

Built for the India Runs on Voice hackathon.

## Status: milestone 1 of 4

Working now:

- Record a Hinglish explanation (up to 90 s) and see it as romanised text.
- Record one English sentence (up to 30 s) and see it as heard.
- Confirm or discard each transcript, re-record, and Clear Session.
- Typing is offered after two failed attempts, or when no API key is set.
- A sample question bank is loaded and served without its key points (no screen uses it yet).

Not built yet: choosing a question, idea cards, gap questions, reordering, the English answer
builder, comparison and read-aloud.

## Run

Needs Docker with Docker Compose.

```sh
docker compose up
```

Open <http://localhost:8000>. The app starts without any configuration; voice needs a Sarvam key.
To set one, copy `.env.example` to `.env`, fill in `SARVAM_API_KEY`, and run `docker compose up` again.
After changing code, run `docker compose up --build`.

| Variable | Default | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | empty | Sarvam AI key, used only by the server. Needed for speech-to-text. |
| `APP_PORT` | `8000` | Port on your computer. |

The microphone works on `localhost`. Any other host needs HTTPS.

## Services used

Sarvam AI speech-to-text (`saaras:v4`): `translit` mode for the Hinglish explanation, `verbatim`
mode for the English sentence.

## Audio and privacy

- The browser converts each recording to 16 kHz mono WAV and sends it to this app's server, which
  sends it to Sarvam AI.
- The server keeps audio in memory only and wipes it after the request.
- If a request fails, the browser holds the recording in memory for Retry, until it succeeds, a new
  recording starts, or the session is cleared.
- Transcripts are stored in the browser's local storage. Clear Session removes them.

## Limits

- Sarvam accepts up to 30 s per request, so longer explanations are cut at quiet points and the
  transcripts joined. A word can be affected if there is no pause near a cut.
- Silence detection is a simple volume threshold. Loud background noise is not detected as such.
- Transcripts can be wrong, which is why each one needs confirmation.
- `verbatim` mode can still change the written form: in a test with synthetic speech, "don't" came
  back as "do not".

## Question bank

`data/questions.json` is a list of entries with `id`, `board`, `class` (8-10), `subject`
(`Science` or `Social Science`), `chapter`, `question`, `key_points`, `source` and
`teacher_verified`. Edit the file to add questions; no code change or rebuild is needed.
Invalid entries are skipped and reported in the server log. The included entries are unverified
samples ("Sample Board").

## Development

```sh
npm install
npm test
npm run build
npm start        # http://localhost:3000
```

Tests replace the Sarvam call with a stand-in; they do not check real transcription quality.
