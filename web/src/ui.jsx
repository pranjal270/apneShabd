// Small shared pieces: icons, the microphone control and her own words.
import { useEffect, useRef } from 'react';
import { useT } from './i18n.jsx';

/** Scrolls something new into view, so nobody has to know it appeared off screen. */
export function useReveal(trigger) {
  const ref = useRef(null);
  useEffect(() => {
    if (!trigger) return;
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' });
  }, [trigger]);
  return ref;
}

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
  flask: 'M9 3h6M10 3v6l-5.500 9.500A1.700 1.700 0 0 0 6 21h12a1.700 1.700 0 0 0 1.500-2.500L14 9V3M7.500 15h9',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  question: 'M4 5h16v12H10l-5 4v-4H4Zm5.500 4a2.500 2.500 0 1 1 3.500 2.300c-.700.300-1 .700-1 1.200M12 14.600v.100',
  star: 'm12 3 2.700 5.700 6.300.800-4.600 4.300 1.200 6.200-5.600-3.100L6.400 20l1.200-6.200L3 9.500l6.300-.800Z',
};

export function Icon({ name }) {
  return (
    <svg className={`icon icon-${name}`} viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

/** A pencil who listens. Its face follows the microphone: idle, starting, recording or processing. */
export function Buddy({ mood = 'idle' }) {
  const busy = mood === 'processing' || mood === 'starting';
  return (
    <svg className={`buddy buddy-${mood}`} viewBox="0 0 80 100" aria-hidden="true">
      <g className="body" stroke="#1f1a52" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
        <path d="M22 20a8 8 0 0 1 8-8h20a8 8 0 0 1 8 8v6H22Z" fill="#ff6fa5" />
        <path d="M22 26h36v9H22Z" fill="#cfe0ff" />
        <path d="M22 35h36v39L40 96 22 74Z" fill="#ffd23f" />
        <path d="M33 87.500 40 96l7-8.500Z" fill="#1f1a52" />
        {busy ? (
          <path d="M29 49h7m8 0h7" fill="none" />
        ) : (
          <g fill="#1f1a52" stroke="none">
            <circle cx="32.500" cy="49" r="4" />
            <circle cx="47.500" cy="49" r="4" />
          </g>
        )}
        {mood === 'recording' ? (
          <ellipse cx="40" cy="63" rx="6" ry="7" fill="#cf1f4a" />
        ) : (
          <path d={busy ? 'M35 63h10' : 'M32 60q8 9 16 0'} fill="none" />
        )}
        {mood === 'recording' && <path d="M12 40q-7 10 0 20M68 40q7 10 0 20" fill="none" />}
      </g>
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
      {!compact && <Buddy mood={phase} />}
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
  const ref = useReveal(code);
  return (
    <div className="failure reveal" role="alert" ref={ref}>
      <p>{error(code)}</p>
      {onRetry && <button type="button" onClick={onRetry}>{t('retry')}</button>}
    </div>
  );
}
