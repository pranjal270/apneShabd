import { useCallback, useState } from 'react';
import { useRecorder } from './useRecorder.js';
import VoiceCommand from './VoiceCommand.jsx';
import { parseYesNo } from './commands.js';
import { useT } from './i18n.jsx';
import { Failure, MicButton, OwnWords, useReveal } from './ui.jsx';

/**
 * One spoken input: record, read the transcript, then say yes or record again.
 * value: { text, typed } while unconfirmed; onConfirm(value) is called once.
 */
export default function VoiceStep({ id, title, prompt, kind, maxSec, speechAvailable, value, onChange, onConfirm, children }) {
  const { t } = useT();
  const [draft, setDraft] = useState('');
  const onTranscript = useCallback((text) => onChange({ text, typed: false }), [onChange]);
  const recorder = useRecorder({ kind, maxSec, onTranscript });
  const { phase } = recorder;
  const confirmRef = useReveal(value && phase === 'idle' ? value.text : null);
  // Typing appears after two failed attempts, or at once when voice cannot work at all.
  const offerTyping = !speechAvailable || recorder.failures >= 2;

  function saveTyped(event) {
    event.preventDefault();
    if (!draft.trim()) return;
    recorder.dismissError();
    onChange({ text: draft, typed: true });
    setDraft('');
  }

  function reject() {
    recorder.reset();
    onChange(null);
  }

  const onAnswer = useCallback(
    (text) => {
      const yes = parseYesNo(text);
      if (yes === null) return false;
      if (yes) onConfirm(value);
      else onChange(null);
      return true;
    },
    [value, onChange, onConfirm],
  );

  return (
    <section className="panel" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      {children}
      <p className="prompt">{prompt}</p>

      <MicButton
        recorder={recorder}
        maxSec={maxSec}
        label={t(value ? 'speakAgain' : 'speak')}
        disabled={!speechAvailable}
      />

      <div aria-live="polite">
        {recorder.error && (
          <Failure code={recorder.error} onRetry={recorder.canRetry && phase === 'idle' ? recorder.retry : null} />
        )}
      </div>

      {value && phase === 'idle' && (
        <div className="confirm reveal" ref={confirmRef}>
          <OwnWords label={t(value.typed ? 'youTyped' : 'youSaid')}>{value.text}</OwnWords>
          <p className="prompt">{t('isRight')}</p>
          <VoiceCommand label={t('sayYesNo')} speechAvailable={speechAvailable} onCommand={onAnswer} alwaysTap>
            <button type="button" className="primary" onClick={() => onConfirm(value)}>{t('yesRight')}</button>
            <button type="button" onClick={reject}>{t('noRemove')}</button>
          </VoiceCommand>
        </div>
      )}

      {offerTyping && (
        <form className="typing" onSubmit={saveTyped}>
          <label htmlFor={`${id}-typed`}>{t('typeInstead')}</label>
          <textarea id={`${id}-typed`} rows="3" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" disabled={!draft.trim()}>{t('showTyped')}</button>
        </form>
      )}
    </section>
  );
}
