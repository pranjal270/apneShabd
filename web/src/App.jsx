import { useCallback, useEffect, useState } from 'react';
import ChooseQuestion from './ChooseQuestion.jsx';
import VoiceStep from './VoiceStep.jsx';
import Cards, { newCards } from './Cards.jsx';
import English from './English.jsx';
import { ProfileForm, Welcome } from './Profile.jsx';
import { LangContext, STRINGS, useT } from './i18n.jsx';
import { loadProfile, saveProfile } from './profile.js';
import { postJson } from './api.js';
import { asksForAnswer } from './commands.js';
import { Buddy, Failure, Icon } from './ui.jsx';

const STORE_KEY = 'apne-shabd-session-v3';
const SUBJECT_CLASS = { Science: 'subject-science', 'Social Science': 'subject-social' };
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
  const [profile, setProfile] = useState(loadProfile);
  const [lang, setLang] = useState(() => loadProfile()?.lang ?? 'en');
  const [session, setSession] = useState(loadSession);
  const [sessionNumber, setSessionNumber] = useState(0);
  const [editing, setEditing] = useState(false);

  // Text stays in this browser so a network failure loses nothing.
  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(session));
    } catch {
      // Storage may be blocked; the page still works without it.
    }
  }, [session]);

  useEffect(() => {
    document.documentElement.lang = lang === 'en' ? 'en-IN' : 'hi-Latn';
  }, [lang]);

  function clearSession() {
    setSession(EMPTY);
    setSessionNumber((n) => n + 1); // remounts the steps, dropping any recording
  }

  function changeLanguage(code) {
    setLang(code);
    if (!profile) return;
    const next = { ...profile, lang: code };
    setProfile(next);
    saveProfile(next);
    // A guiding question already on screen is in the old language.
    setSession((s) => (s.board ? { ...s, board: { ...s.board, gap: null, result: null } } : s));
  }

  function save(next) {
    // Questions depend on class and board.
    if (profile && (profile.classNumber !== next.classNumber || profile.board !== next.board)) clearSession();
    setProfile(next);
    saveProfile(next);
    setEditing(false);
  }

  function deleteProfile() {
    clearSession();
    saveProfile(null);
    setProfile(null);
    setEditing(false);
  }

  return (
    <LangContext.Provider value={lang}>
      <Header
        profile={profile}
        onLang={changeLanguage}
        onProfile={() => setEditing((open) => !open)}
        editing={editing}
      />
      {!profile ? (
        <main>
          <Welcome lang={lang} onLang={changeLanguage} onSave={save} />
        </main>
      ) : (
        <>
          {editing && (
            <main className="narrow">
              <ProfileForm
                profile={profile}
                lang={lang}
                onLang={changeLanguage}
                onSave={save}
                onCancel={() => setEditing(false)}
                onDelete={deleteProfile}
              />
            </main>
          )}
          {/* Hidden rather than removed while editing, so nothing in progress is lost. */}
          <Workspace
            key={sessionNumber}
            hidden={editing}
            profile={profile}
            session={session}
            setSession={setSession}
            onClear={clearSession}
          />
        </>
      )}
    </LangContext.Provider>
  );
}

function Header({ profile, onLang, onProfile, editing }) {
  const { lang, t } = useT();
  return (
    <header className="topbar">
      <div className="brand">
        <span className="logo" aria-hidden="true">अ</span>
        <div>
          <span className="wordmark">Apne Shabd</span>
          <span className="tagline">{t('tagline')}</span>
        </div>
      </div>
      <div className="topbar-actions">
        <div className="segmented" role="group" aria-label={t('language')}>
          {Object.keys(STRINGS).map((code) => (
            <button type="button" key={code} aria-pressed={code === lang} onClick={() => onLang(code)}>
              {code === 'en' ? 'English' : 'Hinglish'}
            </button>
          ))}
        </div>
        {profile && (
          <button type="button" className="profile-button" aria-expanded={editing} onClick={onProfile} title={t('profile')}>
            <Icon name="user" />
            <span>{profile.name.split(' ')[0]}</span>
          </button>
        )}
      </div>
    </header>
  );
}

function Workspace({ hidden, profile, session, setSession, onClear }) {
  const { t } = useT();
  const [status, setStatus] = useState('loading'); // loading | ready | no-key | offline
  const [cardError, setCardError] = useState(null);
  const [refused, setRefused] = useState(false);
  const { question, explanation, board, english } = session;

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

  const setExplanation = useCallback(
    (value) => {
      setRefused(false);
      setCardError(null);
      setSession((s) => ({ ...s, explanation: value }));
    },
    [setSession],
  );
  const setBoard = useCallback(
    (update) => setSession((s) => (s.board ? { ...s, board: update(s.board) } : s)),
    [setSession],
  );
  const setEnglish = useCallback(
    (update) => setSession((s) => (s.english ? { ...s, english: update(s.english) } : s)),
    [setSession],
  );
  // Sentences are kept by card, so going back to the ideas loses nothing.
  const showEnglish = (open) =>
    setSession((s) => ({ ...s, english: { index: 0, sentences: {}, view: 'write', ...s.english, open } }));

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
        setCardError({ code: failure.code, value });
      }
    },
    [setSession],
  );

  const speechAvailable = status === 'ready';
  const inEnglish = Boolean(board && english?.open && board.cards.length);
  const step = !question ? 0 : !board ? 1 : !inEnglish ? 2 : english.view === 'compare' ? 4 : 3;

  return (
    <main className="workspace" hidden={hidden}>
      <aside>
        <div className="greet">
          <Buddy />
          <p className="greeting">{t('hello', { name: profile.name.split(' ')[0] })}</p>
        </div>
        <p className="who">Class {profile.classNumber} · {profile.board}</p>
        <ol className="steps">
          {STRINGS.en.steps.map((_, i) => (
            <li key={i} className={i === step ? 'current' : i < step ? 'done' : ''} aria-current={i === step ? 'step' : undefined}>
              <span className="dot">{i < step ? <Icon name="check" /> : i + 1}</span>
              <span className="step-name">{t('steps')[i]}</span>
            </li>
          ))}
        </ol>
        <p className="promise">{t('promise')}</p>
        {question && <button type="button" className="link" onClick={onClear}>{t('clearSession')}</button>}
      </aside>

      <div className="stage">
        {status === 'no-key' && (
          <p className="notice" role="status"><strong>{t('noKeyTitle')}</strong> {t('noKey')}</p>
        )}
        {status === 'offline' && (
          <div className="notice" role="status">
            <p>{t('offline')}</p>
            <button type="button" onClick={checkStatus}>{t('retry')}</button>
          </div>
        )}

        {!question ? (
          <ChooseQuestion
            profile={profile}
            speechAvailable={speechAvailable}
            onChosen={(chosen) => setSession({ ...EMPTY, question: chosen })}
          />
        ) : (
          <>
            <section className={`question-banner ${SUBJECT_CLASS[question.subject] ?? ''}`}>
              <p>
                {question.id ? question.label : t('ownLabel')}
                {question.id && !question.verified && <span className="badge">{t('unverified')}</span>}
              </p>
              <h1>{question.text}</h1>
            </section>

            {!board ? (
              <>
                <VoiceStep
                  id="explanation"
                  title={t('explainTitle')}
                  prompt={t('explainPrompt')}
                  kind="explanation"
                  maxSec={90}
                  speechAvailable={speechAvailable}
                  value={explanation}
                  onChange={setExplanation}
                  onConfirm={makeCards}
                />
                {refused && <p className="hint-box" role="status">{t('refusalExplain')}</p>}
                {cardError && <Failure code={cardError.code} onRetry={() => makeCards(cardError.value)} />}
              </>
            ) : inEnglish ? (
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
    </main>
  );
}
