import { useCallback, useState } from 'react';
import { useRecorder } from './useRecorder.js';
import { useT } from './i18n.jsx';
import { Failure, MicButton } from './ui.jsx';

/**
 * A short spoken choice. onCommand(text) returns true if it was understood.
 * Tap controls (children) appear after two failed attempts, or when voice is unavailable.
 * alwaysTap keeps them visible, for choices where tapping is just as natural.
 */
export default function VoiceCommand({ label, hint, speechAvailable, onCommand, alwaysTap, children }) {
  const { t } = useT();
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
  const offerTap = alwaysTap || !speechAvailable || recorder.failures + misses >= 2;

  return (
    <div className="command">
      <MicButton
        compact
        recorder={recorder}
        maxSec={10}
        label={label}
        disabled={!speechAvailable}
        onStart={() => {
          setHeard(null);
          recorder.start();
        }}
      />
      {hint && <div className="note">{hint}</div>}
      <div aria-live="polite">
        {heard && (
          <p className={heard.understood ? 'heard' : 'heard missed'}>
            {t('heard', { text: heard.text })}
            {!heard.understood && <span> {t('notUnderstood')}</span>}
          </p>
        )}
        {recorder.error && (
          <Failure code={recorder.error} onRetry={recorder.canRetry && recorder.phase === 'idle' ? recorder.retry : null} />
        )}
      </div>
      {offerTap && children && <div className="tap">{children}</div>}
    </div>
  );
}
