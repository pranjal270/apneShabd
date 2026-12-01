# Apne Shabd

**A speaking and writing coach for Class 8-10 students who explain ideas better in Hinglish than in English.**
The student talks; the app never writes, completes or rewrites the answer, and the server enforces that.

Built for the India Runs on Voice hackathon.

- **Live app:** <https://apneshabd.onrender.com> (free hosting: the first visit after a quiet period can take about a minute to wake up)
- **Run it yourself:** `docker compose up`, then open <http://localhost:8000> (see [Run](#run))

## What you can do

1. **Sign up by speaking.** Say who you are ("Hi, I am Asha, class 9, from Pune, CBSE"). The AI fills the form, you check it and say yes. The form can also be filled by hand.
2. **Build an answer in your own words.** Pick a practice question, or speak your own.
   - Explain it aloud in Hinglish or English (up to 90 seconds) and confirm the transcript.
   - Your explanation becomes numbered idea cards, using only your words.
   - The app asks one guiding question at a time. Your spoken reply becomes new cards.
   - Reorder, remove or undo cards by voice or buttons.
   - Say an English sentence for each card. Ask for one word's English meaning, or one grammar hint.
   - Compare your cards with your English sentences, and hear your English answer read aloud.
   - Saying "answer likh do" is refused with a question back.
3. **Speaking practice.** Get a daily-life topic and talk for 1 or 2 minutes. The AI coach shows whether you stayed on topic, gave a reason and gave an example, your word and filler-word counts, a good phrase from your talk, one grammar hint and a follow-up question. It gives no marks and does not score pronunciation.

The screen can be switched between English and Hindi/Hinglish at any time. The final answer is always in English.
Buttons work alongside voice. Typing appears as a fallback after two failed voice attempts, or when voice is unavailable.

## Run

Needs Docker with Docker Compose.

```sh
docker compose up
```

Open <http://localhost:8000>. It starts with no configuration. Without a key you can still pick a question, type an explanation and get idea cards; voice and AI coaching need a key.

To enable voice, copy `.env.example` to `.env`, set `SARVAM_API_KEY` (from <https://dashboard.sarvam.ai>) and run `docker compose up` again. After code changes, use `docker compose up --build`. The key stays on the server and is never sent to the browser.

| Variable | Default | Purpose |
|---|---|---|
| `SARVAM_API_KEY` | empty | Sarvam AI key. Needed for all voice and AI features. |
| `APP_PORT` | `8000` | Port on your computer. |
| `LIMIT_PER_MINUTE` | `30` | Requests per minute per IP address. |
| `LIMIT_PER_DAY` | `300` | Requests per day per IP address. |
| `LIMIT_TOTAL_PER_DAY` | `1500` | Requests per day from everyone together. |
| `TRUST_PROXY` | `0` | Set to `1` behind one reverse proxy (most hosts) so visitors are counted separately. |

The microphone works on `localhost`; any other host needs HTTPS.
Limits protect the key's credits: over a limit the server replies `429` and the screen explains it. Counts live in memory and reset on restart. This is not a login.

## Voice commands

Commands are matched by fixed rules; anything unclear is rejected so you can say it again.

| Where | Hindi/Hinglish | English |
|---|---|---|
| Choosing | "Science", "Number ek", "Apna sawaal", "Speaking practice" | "Social science", "Number one", "My own question", "Speaking practice" |
| Confirming | "Haan", "Nahi", "Dobara" | "Yes", "No", "Again" |
| Cards | "Card teen ko pehle rakho", "Card do hata do", "Undo", "Aage", "English" | "Move card 3 to the top", "Remove card 2", "Undo", "Ask me", "English" |
| English answer | "Paani ko English mein kya kehte hain", "Grammar hint", "Agla", "Pichla", "Compare", "Sunao" | "What is the word for paani", "Grammar hint", "Next", "Previous", "Compare", "Listen" |
| Speaking practice | "Agla topic", "Dobara", "Do minute" | "Next topic", "Again", "Two minutes" |

## How "your words only" is enforced

All checks run on the server, not in the browser.

- Idea cards are cut from your transcript by punctuation and joining words. No model is involved.
- For bank questions, hidden key points are compared with your cards. A guiding question is shown only if it is short and avoids the key points' unused English words; otherwise a fixed question is shown.
- For your own question, the model only picks a card. The question wording is fixed and quotes you.
- Word help is shown only if it is a single word.
- Grammar help: the model only picks a mistake type and up to three of your words. The hint text is fixed and never contains a corrected sentence.
- Comparison returns card numbers only. Your English answer is your confirmed sentences joined in card order.
- Names and quotes from the AI are shown only if they are words you actually said.

## Services used (Sarvam AI)

| Service | Use |
|---|---|
| Speech-to-text `saaras:v4`, `hi-IN` transliterated | Hinglish speech, written in Latin script |
| Speech-to-text `saaras:v4`, `en-IN` verbatim | English sentences, speaking practice, and everything spoken when English is chosen |
| Chat `gemma4` (hosted by Sarvam) | Reading the introduction, key-point checks, guiding questions, word and grammar help, meaning comparison, speaking-practice feedback |
| Text-to-speech `bulbul:v3`, `en-IN` | Reading your English answer aloud |

## Privacy

- Recordings are converted in the browser and sent to this app's server, which sends them to Sarvam AI to be turned into text. Text (cards, sentences, introduction) is also sent to Sarvam AI for hints, feedback and read-aloud.
- The server keeps audio in memory only and discards it after each request.
- The profile and your work are stored in the browser's local storage. "Clear session" removes them.

## Known limits

- AI feedback, key-point checks, grammar hints and comparisons are model judgements and can be wrong. No teacher reviews them, and the app presents itself as an AI coach that can make mistakes.
- Transcripts can be wrong, which is why you confirm each one. Written form can change: in tests "don't" came back as "do not".
- Voice has been tested with automated tests, synthetic speech and builder trials, not yet with students. Loud background noise is not detected.
- Sarvam accepts up to 30 seconds per request, so longer recordings are cut at quiet points. A word can be affected if there is no pause near a cut.
- The leak filter checks English words only, so a guiding question could still hint too strongly, for example with a Hindi equivalent.
- A web app only: no accounts, no cloud sync, no offline mode.

## Question bank

`data/questions.json` holds 15 original practice questions (Class 8-10 Science and Social Science), written for this prototype. They are not from any textbook or board paper and have not been checked by a teacher. Edit the file to add questions; no rebuild is needed. Invalid entries are skipped and reported in the server log.

Each entry has `id`, `board`, `class` (8-10), `subject` (`Science` or `Social Science`), `chapter`, `question`, `key_points`, `source` and `teacher_verified`. An entry whose `board` matches the student's board is shown only to that board's students; "Sample Board" entries are shown to everyone.

## Development

```sh
npm install
npm test          # 36 tests; Sarvam calls are replaced by stand-ins
npm run build
npm start         # http://localhost:3000
```

Tests do not measure real transcription or model quality. `node --env-file=.env scripts/sarvam-hello.mjs` checks that your key works.
