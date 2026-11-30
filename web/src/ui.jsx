// Small shared pieces: icons, the microphone control and her own words.
import { useT } from './i18n.jsx';

const PATHS = {
  mic: 'M12 15a3.5 3.5 0 0 0 3.500-3.5v-5a3.500 3.500 0 0 0-7 0v5A3.500 3.500 0 0 0 12 15Zm-6.500-3.500a6.500 6.500 0 0 0 13 0M12 18v3.500M8.500 21.500h7',
  stop: 'M7 7h10v10H7z',
  up: 'M12 19V5m-6 6 6-6 6 6',
  down: 'M12 5v14m-6-6 6 6 6-6',
  trash: 'M4 7h16M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10 11v5m4-5v5',
  undo: 'M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12h-2',
  sound: 'M4 9.500v5h4l5 4.500V5L8 9.500H4Zm12.500-1a5 5 0 0 1 0 7M19 6a8.500 8.500 0 0 1 0 12',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  back: 'M19 12H5m6-6-6 6 6 6',
  check: 'm5 12.500 4.500 4.500L19 7.500',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7.500 8.500c1-4 4-5.500 7.500-5.500s6.500 1.500 7.500 5.500',
  lock: 'M6.500 10.500h11v10h-11zm2.500 0V7.500a3 3 0 0 1 6 0v3',
};

export function Icon({ name }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** The one control for speaking. phase comes from useRecorder. */
export function MicButton({ recorder, maxSec, label, disabled, onStart, compact }) {
  const { t } = useT();
  const { phase, seconds } = recorder;
  const recording = phase === 'recording';
  const text =
    phase === 'processing' ? t('transcribing') : phase === 'starting' ? t('micOpening') : recording ? t('listening') : label;

  return (
    <div className={`mic ${compact ? 'mic-compact' : ''} mic-${phase}`}>
      <button
        type="button"
        className="mic-button"
        aria-label={recording ? t('stop') : label}
        disabled={!recording && (disabled || phase !== 'idle')}
        onClick={recording ? recorder.stop : (onStart ?? recorder.start)}
      >
        <Icon name={recording ? 'stop' : 'mic'} />
      </button>
      <div className="mic-text">
        <span className="mic-label">{text}</span>
        {recording && (
          <>
            <span className="mic-time">
              {seconds}s / {maxSec}s · {t('stop')}
            </span>
            <progress max={maxSec} value={seconds} aria-hidden="true" />
          </>
        )}
      </div>
    </div>
  );
}

/** Her words, always set apart from the app's words. */
export function OwnWords({ children, label }) {
  return (
    <figure className="own">
      {label && <figcaption>{label}</figcaption>}
      <blockquote>{children}</blockquote>
    </figure>
  );
}

export function Failure({ code, onRetry }) {
  const { t, error } = useT();
  return (
    <div className="failure" role="alert">
      <p>{error(code)}</p>
      {onRetry && <button type="button" onClick={onRetry}>{t('retry')}</button>}
    </div>
  );
}
