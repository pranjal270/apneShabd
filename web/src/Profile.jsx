import { useState } from 'react';
import { STRINGS, useT } from './i18n.jsx';
import { boardOptions, STATES } from './profile.js';
import { Buddy, Icon, OwnWords } from './ui.jsx';

/** The typed details form, used on first visit and again to edit. */
export function ProfileForm({ profile, lang, onLang, onSave, onCancel, onDelete }) {
  const { t } = useT();
  const [form, setForm] = useState(profile ?? { name: '', classNumber: '', state: '', board: '' });
  const [deleting, setDeleting] = useState(false);
  const set = (change) => setForm((f) => ({ ...f, ...change }));
  const boards = boardOptions(form.state);
  const complete = form.name.trim() && form.classNumber && form.state && boards.includes(form.board);

  function submit(event) {
    event.preventDefault();
    if (complete) onSave({ ...form, name: form.name.trim(), lang });
  }

  return (
    <form className="panel profile-form" onSubmit={submit}>
      <h2>{t(profile ? 'editTitle' : 'formTitle')}</h2>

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

      <p className="note with-icon"><Icon name="lock" />{t('localOnly')}</p>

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
      <ProfileForm {...props} />
    </div>
  );
}
