import { useCallback, useState } from 'react';
import { useRecorder } from './useRecorder.js';

/**
 * A short spoken choice. onCommand(text) returns true if it was understood.
 * Tap controls (children) appear after two failed attempts, or when voice is unavailable.
 */
export default function VoiceCommand({ label, hint, speechAvailable, onCommand, children }) {
  const [heard, setHeard] = useState(null);
  const [misses, setMisses] = useState(0);
  const onTranscript = useCallback(
    (text) => {
      const understood = onCommand(text);
      setHeard({ text, understood });
      setMisses((count) => (understood ? 0 : count + 1));
    },
    [onCommand],
  );
  const recorder = useRecorder({ kind: 'command', maxSec: 10, onTranscript });
  const { phase } = recorder;
  const offerTap = !speechAvailable || recorder.failures + misses >= 2;

  return (
    <div className="command">
      <p className="hint">{hint}</p>
      {phase === 'recording' ? (
        <button type="button" className="record stop" onClick={recorder.stop}>■ Rokiye ({recorder.seconds}s)</button>
      ) : (
        <button
          type="button"
          className="record small"
          disabled={!speechAvailable || phase !== 'idle'}
          onClick={() => {
            setHeard(null);
            recorder.start();
          }}
        >
          {phase === 'processing' ? 'Sun rahe hain…' : phase === 'starting' ? 'Mic khul raha hai…' : `🎤 ${label}`}
        </button>
      )}
      <div aria-live="polite">
        {heard && (
          <p className={heard.understood ? 'label' : 'error'}>
            Suna: “{heard.text}”{heard.understood ? '' : ' — samajh nahi aaya, dobara boliye.'}
          </p>
        )}
        {recorder.error && (
          <div className="error">
            <p>{recorder.error}</p>
            {recorder.canRetry && phase === 'idle' && <button type="button" onClick={recorder.retry}>Retry</button>}
          </div>
        )}
      </div>
      {offerTap && children && <div className="row tap">{children}</div>}
    </div>
  );
}
