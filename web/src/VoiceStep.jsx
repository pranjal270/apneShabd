import { useCallback, useState } from 'react';
import { useRecorder } from './useRecorder.js';

/**
 * One spoken input: record, read the transcript, then confirm or re-record.
 * value: { text, confirmed, typed } or null
 */
export default function VoiceStep({ id, title, prompt, kind, maxSec, speechAvailable, value, onChange }) {
  const [draft, setDraft] = useState('');
  const onTranscript = useCallback((text) => onChange({ text, confirmed: false, typed: false }), [onChange]);
  const recorder = useRecorder({ kind, maxSec, onTranscript });
  const { phase } = recorder;
  // Typing appears after two failed attempts, or at once when voice cannot work at all.
  const offerTyping = !speechAvailable || recorder.failures >= 2;

  function saveTyped(event) {
    event.preventDefault();
    if (!draft.trim()) return;
    recorder.dismissError();
    onChange({ text: draft, confirmed: false, typed: true });
    setDraft('');
  }

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{title}</h2>
      <p className="prompt">{prompt}</p>

      {phase === 'recording' ? (
        <button type="button" className="record stop" onClick={recorder.stop}>
          ■ Rokiye ({recorder.seconds}s / {maxSec}s)
        </button>
      ) : (
        <button
          type="button"
          className="record"
          onClick={recorder.start}
          disabled={!speechAvailable || phase !== 'idle'}
        >
          {phase === 'processing' ? 'Likh rahe hain…' : phase === 'starting' ? 'Mic khul raha hai…' : value ? '● Dobara record karein' : '● Boliye'}
        </button>
      )}

      <div aria-live="polite">
        {recorder.error && (
          <div className="error">
            <p>{recorder.error}</p>
            {recorder.canRetry && phase === 'idle' && (
              <button type="button" onClick={recorder.retry}>Retry</button>
            )}
          </div>
        )}

        {value && phase === 'idle' && (
          <div className="transcript">
            <p className="label">{value.typed ? 'Aapne likha' : 'Aapne kaha'}</p>
            <blockquote>{value.text}</blockquote>
            {value.confirmed ? (
              <p className="ok">✓ Confirm ho gaya</p>
            ) : (
              <div className="row">
                <button type="button" className="primary" onClick={() => onChange({ ...value, confirmed: true })}>
                  Haan, sahi hai
                </button>
                <button
                  type="button"
                  onClick={() => {
                    recorder.reset();
                    onChange(null);
                  }}
                >
                  Nahi, hatayein
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {offerTyping && (
        <form className="typing" onSubmit={saveTyped}>
          <label htmlFor={`${id}-typed`}>Ya yahan type karein</label>
          <textarea id={`${id}-typed`} rows="3" value={draft} onChange={(event) => setDraft(event.target.value)} />
          <button type="submit" disabled={!draft.trim()}>Dikhayein</button>
        </form>
      )}
    </section>
  );
}
