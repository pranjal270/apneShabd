# Apne Shabd

Helps a Class 8-10 student who can explain an idea in Hinglish, or simple English, build their own
answer in English.
The app does not write, complete or rewrite the answer.

Built for the India Runs on Voice hackathon.

## What works

- On first use, the student introduces themself by voice (name, class, state, school board). The AI
  fills the form, the student checks it and says yes. The form can also be filled by hand.
  The introduction is sent to the server and Sarvam AI to be read; the saved details stay in the
  browser and can be edited or deleted at any time.
- **Speaking practice:** a topic from daily life, up to 1 or 2 minutes of spoken English, then
  feedback from the AI coach: whether you stayed on topic, gave a reason and gave an example, a word
  and filler-word count, a good phrase quoted from your talk, one grammar hint and a follow-up
  question. It does not score pronunciation or give marks.
- English or Hindi/Hinglish, switchable at any time: screen text, hints, guiding questions, and the
  language used for the spoken explanation and commands. The school answer is always in English.

1. Choose subject and question by voice or tap, or speak your own homework question and confirm it.
2. Explain in your chosen language (up to 90 s), read the transcript and say yes or no.
3. Idea cards: your explanation split into numbered cards, using only your words.
4. One guiding question at a time. Your spoken reply is added as new cards.
   - Bank questions are compared with hidden key points; at most two asks per point, then
     you are asked to move on to English.
   - Your own question: only unclear cards are asked about; the content is not checked.
5. Reorder or remove cards by voice, with undo; removal asks for confirmation.
6. Say an English sentence for each card. The confirmed transcript is saved as heard.
   - Word help returns one English word for a Hinglish word or short phrase.
   - Grammar help gives one hint about one mistake, never a corrected sentence.
7. "Answer likh do" or "sentence bana do" is refused with a question back.
8. See each explanation card beside your English sentence, ask which meanings seem different, and hear
   your English answer read aloud. Recording is blocked while the app is speaking.

Buttons work alongside voice for choices and card editing. Typing the explanation appears after two
failed voice attempts, or when voice is unavailable.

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
| `LIMIT_PER_MINUTE` | `30` | Requests per minute from one IP address. |
| `LIMIT_PER_DAY` | `300` | Requests per day from one IP address. |
| `LIMIT_TOTAL_PER_DAY` | `1500` | Requests per day from everyone together. |
| `TRUST_PROXY` | `0` | Set to `1` behind one reverse proxy, so visitors are counted separately. |

Without a key you can still choose a question and type an explanation to get idea cards.
The microphone works on `localhost`. Any other host needs HTTPS.

## Voice commands

| Where | Hindi/Hinglish | English |
|---|---|---|
| Choosing | "Science", "Number ek", "Apna sawaal" | "Social science", "Number one", "My own question" |
| Confirming | "Haan", "Nahi", "Dobara" | "Yes", "No", "Again" |
| Cards | "Card teen ko pehle rakho", "Card do hata do", "Undo", "Aage", "English" | "Move card 3 to the top", "Remove card 2", "Undo", "Ask me", "English" |
| English answer | "Paani ko English mein kya kehte hain", "Grammar hint", "Agla", "Pichla", "Compare", "Sunao" | "What is the word for paani", "Grammar hint", "Next", "Previous", "Compare", "Listen" |

Commands are matched by fixed rules. Anything unclear is rejected so you can say it again.

## Services used

| Sarvam AI service | Use |
|---|---|
| Speech-to-text `saaras:v4`, `translit`, `hi-IN` | Hinglish explanation, own question and commands, in Latin script |
| Speech-to-text `saaras:v4`, `verbatim`, `en-IN` | English sentences, speaking practice, and everything spoken when English is chosen |
| Chat `gemma4` (hosted by Sarvam) | Reading the introduction, checking which key points were said, guiding questions, unclear cards, word help, grammar hints, meaning comparison, speaking-practice feedback |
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

## Usage limits

The routes that call Sarvam (speech-to-text, introduction, coaching, guiding questions, word help,
grammar hints, comparison and read-aloud) are limited, to protect the key's credits. Over a limit the server replies `429` with
`Retry-After`, and the screen explains it in your language.

- A limit counts requests to this app, not Sarvam calls: a 90 s recording is one request but can be
  four speech-to-text calls. Invalid requests count too.
- Students behind one shared connection, such as a school network, share one IP address and its limit.
- Counts are kept in memory and reset when the app restarts. A day means 24 hours from the first
  request counted.
- These limits are not a login. Anyone who can open the app can use it until a limit is reached.

## Audio and privacy

- The browser converts each recording to 16 kHz mono WAV and sends it to this app's server, which
  sends it to Sarvam AI. Card, question and sentence text is also sent to Sarvam AI for guiding questions, help, comparison and
  read-aloud.
- The server keeps audio in memory only and wipes it after the request.
- If a request fails, the browser holds the recording in memory for Retry, until it succeeds, a new
  recording starts, or the session is cleared.
- Text is stored in the browser's local storage. Clear Session removes it.

## Limits

- AI coach feedback is a language model's judgement and can be wrong. No teacher reviews it.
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
- With English chosen, a Hindi word inside a spoken command may be heard as its English word (seen
  with "paani" and synthetic speech).
- The app runs in a web browser. It is not a mobile app and has no accounts or cloud sync.

## Question bank

`data/questions.json` is a list of entries with `id`, `board`, `class` (8-10), `subject`
(`Science` or `Social Science`), `chapter`, `question`, `key_points`, `source` and
`teacher_verified`. Edit the file to add questions; no code change or rebuild is needed. Invalid
entries are skipped and reported in the server log.

The 15 included questions are original practice questions written for this prototype. They are not
from any textbook or board paper, and are not checked by a teacher. The app presents itself as an AI coach that can make mistakes.
They use the board "Sample Board", which is shown to students of every board. An entry whose `board`
matches a board name in the sign-up form (for example `CBSE` or `Maharashtra State Board`) is shown
only to that board's students, listed first. No board-specific questions are included.

## Development

```sh
npm install
npm test
npm run build
npm start        # http://localhost:3000
```

`node --env-file=.env scripts/sarvam-hello.mjs` checks that your key works.
Tests replace Sarvam calls with stand-ins; they do not measure real transcription or model quality.
