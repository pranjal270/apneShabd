import { useEffect, useState } from 'react';
import VoiceCommand from './VoiceCommand.jsx';
import VoiceStep from './VoiceStep.jsx';
import { postJson } from './api.js';
import { parseYesNo } from './commands.js';
import { STRINGS, useT } from './i18n.jsx';
import { boardOptions, STATES } from './profile.js';
import { Buddy, Failure, Icon, OwnWords } from './ui.jsx';

const BLANK = { name: '', classNumber: '', state: '', board: '' };
const isComplete = (form) =>
  Boolean(form.name.trim() && form.classNumber && form.state && boardOptions(form.state).includes(form.board));

/** Turns what the AI heard into form values. Anything unheard or unknown stays empty. */
export function fromIntroduction(heard) {
  const state = STATES.find((s) => s.toLowerCase() === heard.state?.toLowerCase()) ?? '';
  const board = heard.board === 'State Board' ? (state && `${state} State Board`) : heard.board;
  return {
    name: heard.name ?? '',
    classNumber: heard.classNumber ?? '',
    state,
    board: board && boardOptions(state).includes(board) ? board : '',
  };
}

function LanguageChoice({ lang, onLang }) {
  const { t } = useT();
  return (
    <fieldset className="language-choice">
      <legend>{t('formLanguage')}</legend>
      <div className="choices">
        {Object.keys(STRINGS).map((code) => (
          <label key={code} className={code === lang ? 'selected' : ''}>
            <input type="radio" name="lang" value={code} checked={code === lang} onChange={() => onLang(code)} />
            {STRINGS[code].langName}
          </label>
        ))}
      </div>
      <p className="note">{t('formLanguageNote')}</p>
    </fieldset>
  );
}

/** The details form: filled by voice or by hand on first visit, and used again to edit. */
export function ProfileForm({ profile, initial, spoken, speechAvailable, onRedo, lang, onLang, onSave, onCancel, onDelete }) {
  const { t } = useT();
  const [form, setForm] = useState(profile ?? initial ?? BLANK);
  const [deleting, setDeleting] = useState(false);
  const set = (change) => setForm((f) => ({ ...f, ...change }));
  const boards = boardOptions(form.state);
  const complete = isComplete(form);
  const save = () => complete && onSave({ ...form, name: form.name.trim(), lang });

  function submit(event) {
    event.preventDefault();
    save();
  }

  function onAnswer(text) {
    const yes = parseYesNo(text);
    if (yes === null || (yes && !complete)) return false;
    if (yes) save();
    else onRedo();
    return true;
  }

  return (
    <form className="panel profile-form" onSubmit={submit}>
      <h2>{t(profile ? 'editTitle' : 'formTitle')}</h2>

      {spoken ? (
        <>
          <p className="hint-box" role="status">{t(complete ? 'introFilled' : 'introMissing')}</p>
          <VoiceCommand label={t('sayYesNo')} speechAvailable={speechAvailable} onCommand={onAnswer} />
          <button type="button" className="link" onClick={onRedo}>{t('introAgain')}</button>
        </>
      ) : (
        <LanguageChoice lang={lang} onLang={onLang} />
      )}

      <label className="field">
        {t('name')}
        <input value={form.name} maxLength={60} autoComplete="given-name" required onChange={(e) => set({ name: e.target.value })} />
      </label>

      <fieldset>
        <legend>{t('classLabel')}</legend>
        <div className="choices three">
          {[8, 9, 10].map((n) => (
            <label key={n} className={form.classNumber === n ? 'selected' : ''}>
              <input type="radio" name="class" checked={form.classNumber === n} required onChange={() => set({ classNumber: n })} />
              {n}
            </label>
          ))}
        </div>
      </fieldset>

      <label className="field">
        {t('stateLabel')}
        <select
          value={form.state}
          required
          onChange={(e) => {
            const state = e.target.value;
            // A state board belongs to the previous state, so choose the board again.
            set({ state, board: boardOptions(state).includes(form.board) ? form.board : '' });
          }}
        >
          <option value="" disabled>{t('choose')}</option>
          {STATES.map((state) => <option key={state}>{state}</option>)}
        </select>
      </label>

      <label className="field">
        {t('boardLabel')}
        <select value={form.board} required onChange={(e) => set({ board: e.target.value })}>
          <option value="" disabled>{t('choose')}</option>
          {boards.map((board) => <option key={board}>{board}</option>)}
        </select>
      </label>

      <p className="note with-icon"><Icon name="lock" />{t(spoken ? 'localSpoken' : 'localOnly')}</p>

      <div className="actions">
        <button type="submit" className="primary" disabled={!complete}>{t(profile ? 'save' : 'start')}</button>
        {onCancel && <button type="button" onClick={onCancel}>{t('cancel')}</button>}
      </div>
      {onDelete && (
        <button type="button" className="link danger" onClick={deleting ? onDelete : () => setDeleting(true)}>
          {t(deleting ? 'confirmDelete' : 'deleteProfile')}
        </button>
      )}
    </form>
  );
}

/** First visit: one spoken introduction instead of a form. The form remains for corrections. */
function SignUp(props) {
  const { lang, onLang, speechAvailable } = props;
  const { t } = useT();
  const [said, setSaid] = useState(null);
  const [heard, setHeard] = useState(null); // { form, spoken }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // On a phone the form sits below the headline: bring it into view once it is filled.
  useEffect(() => {
    if (heard) document.querySelector('.profile-form')?.scrollIntoView({ block: 'start' });
  }, [heard]);

  async function read(value) {
    setBusy(true);
    setError(null);
    try {
      const reply = await postJson('/api/profile', { text: value.text });
      setHeard({ form: fromIntroduction(reply), spoken: true });
      setSaid(null);
    } catch (failure) {
      setError({ code: failure.code, value });
    } finally {
      setBusy(false);
    }
  }

  if (heard || !speechAvailable) {
    return (
      <ProfileForm
        {...props}
        key={heard ? 'filled' : 'empty'}
        initial={heard?.form}
        spoken={heard?.spoken}
        onRedo={() => setHeard(null)}
      />
    );
  }

  return (
    <div>
      <VoiceStep
        id="intro"
        title={t('introTitle')}
        prompt={t('introPrompt')}
        kind="intro"
        maxSec={30}
        speechAvailable={speechAvailable}
        value={said}
        onChange={setSaid}
        onConfirm={read}
      >
        <LanguageChoice lang={lang} onLang={onLang} />
        <OwnWords label={t('introExampleLabel')}>{t('introExample')}</OwnWords>
      </VoiceStep>
      <p className="note">{t('localSpoken')}</p>
      {busy && <p className="working" role="status">{t('thinking')}</p>}
      {error && <Failure code={error.code} onRetry={busy ? null : () => read(error.value)} />}
      <button type="button" className="link" onClick={() => setHeard({ form: BLANK })}>{t('introType')}</button>
    </div>
  );
}

export function Welcome(props) {
  const { t } = useT();
  // The second sentence of the headline gets the highlighter.
  const [first, ...rest] = t('welcomeTitle').split('. ');
  return (
    <div className="welcome">
      <section className="intro">
        <h1>
          {first}. <mark>{rest.join('. ')}</mark>
        </h1>
        <p>{t('welcomeBody')}</p>
        <div className="example" aria-label={t('exampleLabel')}>
          <OwnWords label={t('exampleYou')}>{t('exampleSaid')}</OwnWords>
          <OwnWords label={t('exampleThen')}>{t('exampleWritten')}</OwnWords>
          <div className="example-end">
            <Buddy />
            <p>{t('exampleNote')}</p>
          </div>
        </div>
      </section>
      <SignUp {...props} />
    </div>
  );
}
