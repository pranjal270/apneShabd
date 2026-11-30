import { useCallback, useEffect, useState } from 'react';
import ChooseQuestion from './ChooseQuestion.jsx';
import VoiceStep from './VoiceStep.jsx';
import Cards, { newCards } from './Cards.jsx';
import English from './English.jsx';
import { postJson } from './api.js';
import { asksForAnswer } from './commands.js';

const STORE_KEY = 'apne-shabd-session-v2';
// board: null until her explanation is confirmed. english: null until she starts the English answer.
const EMPTY = { question: null, explanation: null, board: null, english: null };

function loadSession() {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(STORE_KEY)) };
  } catch {
    return EMPTY;
  }
}

export default function App() {
  const [session, setSession] = useState(loadSession);
  const [sessionNumber, setSessionNumber] = useState(0);
  const [status, setStatus] = useState('loading'); // loading | ready | no-key | offline
  const [cardError, setCardError] = useState(null);
  const [refused, setRefused] = useState(false);

  const checkStatus = useCallback(async () => {
    setStatus('loading');
    try {
      const response = await fetch('/api/status');
      if (!response.ok) throw new Error('status');
      setStatus((await response.json()).speechAvailable ? 'ready' : 'no-key');
    } catch {
      setStatus('offline');
    }
  }, []);

  useEffect(() => {
    checkStatus();
  }, [checkStatus]);

  // Text stays in this browser so a network failure loses nothing.
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(session));
    } catch {
      // Storage may be blocked; the page still works without it.
    }
  }, [session]);

  const setExplanation = useCallback((explanation) => {
    setRefused(false);
    setCardError(null);
    setSession((s) => ({ ...s, explanation }));
  }, []);

  const setBoard = useCallback(
    (update) => setSession((s) => (s.board ? { ...s, board: update(s.board) } : s)),
    [],
  );

  const makeCards = useCallback(
    async (value) => {
      // "answer likh do" is not an explanation.
      if (asksForAnswer(value.text) && value.text.split(/\s+/).length <= 12) {
        setRefused(true);
        setSession((s) => ({ ...s, explanation: null }));
        return;
      }
      setCardError(null);
      try {
        const { cards } = await postJson('/api/cards', { text: value.text });
        setSession((s) => ({ ...s, board: { cards: newCards(cards), history: [], asked: {}, gap: null, result: null } }));
      } catch (failure) {
        setCardError({ message: failure.message, value });
      }
    },
    [],
  );

  const setEnglish = useCallback(
    (update) => setSession((s) => (s.english ? { ...s, english: update(s.english) } : s)),
    [],
  );
  // Sentences are kept by card, so going back to the cards loses nothing.
  const showEnglish = (open) =>
    setSession((s) => ({ ...s, english: { index: 0, sentences: {}, view: 'write', ...s.english, open } }));

  function clearSession() {
    setSession(EMPTY);
    setRefused(false);
    setCardError(null);
    setSessionNumber((n) => n + 1); // remounts the steps, dropping any recording
  }

  const speechAvailable = status === 'ready';
  const { question, explanation, board, english } = session;

  return (
    <main>
      <header>
        <h1>Apne Shabd</h1>
        <p>Apne shabdon mein boliye. Yeh app aapka answer nahi likhta.</p>
      </header>

      {status === 'no-key' && (
        <p className="notice" role="status">
          <strong>Voice aur guiding sawaal abhi band hain.</strong> Inke liye <code>SARVAM_API_KEY</code> set karke app
          restart karein. Tab tak type karke idea cards bana sakte hain.
        </p>
      )}
      {status === 'offline' && (
        <div className="notice" role="status">
          <p>Server se connect nahi ho paya.</p>
          <button type="button" onClick={checkStatus}>Retry</button>
        </div>
      )}

      <div key={sessionNumber}>
        {!question ? (
          <ChooseQuestion
            speechAvailable={speechAvailable}
            onChosen={(chosen) => setSession({ ...EMPTY, question: chosen })}
          />
        ) : (
          <>
            <section className="card question">
              <p className="label">
                {question.label}
                {question.id && !question.verified && <span className="badge">Unverified</span>}
              </p>
              <h2>{question.text}</h2>
            </section>

            {!board ? (
              <>
                <VoiceStep
                  id="explanation"
                  title="2. Hinglish mein samjhaiye"
                  prompt="Apne shabdon mein samjhaiye."
                  kind="explanation"
                  maxSec={90}
                  speechAvailable={speechAvailable}
                  value={explanation}
                  onChange={setExplanation}
                  onConfirm={makeCards}
                />
                {refused && (
                  <p className="gap" role="status">
                    Answer main nahi likhta. Aap batayein: is sawaal ke baare mein aapko sabse pehle kya yaad aata hai?
                  </p>
                )}
                {cardError && (
                  <div className="error">
                    <p>{cardError.message}</p>
                    <button type="button" onClick={() => makeCards(cardError.value)}>Retry</button>
                  </div>
                )}
              </>
            ) : english?.open && board.cards.length ? (
              <English
                cards={board.cards}
                english={english}
                setEnglish={setEnglish}
                onBack={() => showEnglish(false)}
                speechAvailable={speechAvailable}
              />
            ) : (
              <Cards
                question={question}
                board={board}
                setBoard={setBoard}
                onEnglish={() => showEnglish(true)}
                speechAvailable={speechAvailable}
              />
            )}
          </>
        )}
      </div>

      <footer>
        <p>
          Aapki recording aur text Sarvam AI (ek external service) ko bheje jaate hain: text banane, madad dene aur
          padh kar sunane ke liye. App audio ko disk par save nahi karta aur transcript banne ke baad use hata deta hai. Text is
          browser mein rehta hai.
        </p>
        <button type="button" onClick={clearSession}>Clear Session</button>
      </footer>
    </main>
  );
}
