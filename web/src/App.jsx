import { useCallback, useEffect, useState } from 'react';
import VoiceStep from './VoiceStep.jsx';

const STORE_KEY = 'apne-shabd-session';
const EMPTY = { explanation: null, sentence: null };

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

  const setExplanation = useCallback((explanation) => setSession((s) => ({ ...s, explanation })), []);
  const setSentence = useCallback((sentence) => setSession((s) => ({ ...s, sentence })), []);

  function clearSession() {
    setSession(EMPTY);
    setSessionNumber((n) => n + 1); // remounts the steps, dropping any recording
  }

  const speechAvailable = status === 'ready';

  return (
    <main>
      <header>
        <h1>Apne Shabd</h1>
        <p>Apne shabdon mein boliye. Yeh app aapka answer nahi likhta.</p>
      </header>

      {status === 'no-key' && (
        <p className="notice" role="status">
          <strong>Voice abhi band hai.</strong> Speech-to-text ke liye <code>SARVAM_API_KEY</code> set karke app restart
          karein. Tab tak type kar sakte hain.
        </p>
      )}
      {status === 'offline' && (
        <div className="notice" role="status">
          <p>Server se connect nahi ho paya.</p>
          <button type="button" onClick={checkStatus}>Retry</button>
        </div>
      )}

      <VoiceStep
        key={`explanation-${sessionNumber}`}
        id="explanation"
        title="1. Hinglish mein samjhaiye"
        prompt="Apne shabdon mein samjhaiye."
        kind="explanation"
        maxSec={90}
        speechAvailable={speechAvailable}
        value={session.explanation}
        onChange={setExplanation}
      />
      <VoiceStep
        key={`sentence-${sessionNumber}`}
        id="sentence"
        title="2. Ek English sentence boliye"
        prompt="Say one sentence in English. It is saved exactly as heard."
        kind="sentence"
        maxSec={30}
        speechAvailable={speechAvailable}
        value={session.sentence}
        onChange={setSentence}
      />

      <footer>
        <p>
          Aapki recording text banane ke liye Sarvam AI (ek external service) ko bheji jaati hai. App audio ko disk par
          save nahi karta aur transcript banne ke baad use hata deta hai. Text sirf is browser mein rehta hai.
        </p>
        <button type="button" onClick={clearSession}>Clear Session</button>
      </footer>
    </main>
  );
}
