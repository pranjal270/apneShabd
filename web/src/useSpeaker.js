import { useCallback, useEffect, useRef, useState } from 'react';
import { isRecording, setAppSpeaking } from './useRecorder.js';
import { ApiError } from './api.js';

/** Reads text aloud. phase: idle | loading | playing; error is a code from i18n. */
export function useSpeaker() {
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState(null);
  const player = useRef(null);
  const generation = useRef(0);

  const stop = useCallback(() => {
    generation.current += 1;
    const current = player.current;
    player.current = null;
    if (current) {
      current.audio.pause();
      URL.revokeObjectURL(current.url);
    }
    setAppSpeaking(false);
    setPhase('idle');
  }, []);

  useEffect(() => stop, [stop]);

  const speak = useCallback(
    async (text) => {
      stop();
      if (isRecording()) {
        setError('stop_recording');
        return;
      }
      const mine = generation.current;
      setError(null);
      setPhase('loading');
      // Blocks recording from the moment she asks, including while the audio loads.
      setAppSpeaking(true);
      try {
        const response = await fetch('/api/speak', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        if (!response.ok) throw new ApiError((await response.json()).error?.code);
        const url = URL.createObjectURL(await response.blob());
        if (mine !== generation.current) {
          URL.revokeObjectURL(url);
          return;
        }
        const audio = new Audio(url);
        player.current = { audio, url };
        audio.onended = stop;
        await audio.play();
        setPhase('playing');
      } catch (failure) {
        if (mine !== generation.current) return;
        stop();
        setError(failure.code ?? 'playback_failed');
      }
    },
    [stop],
  );

  return { phase, error, speak, stop };
}
