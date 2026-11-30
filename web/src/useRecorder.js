import { useCallback, useEffect, useRef, useState } from 'react';
import { toWav } from './audio.js';
import { useT } from './i18n.jsx';

// Only one recorder may use the microphone at a time.
let activeRecorder = null;
// The app must never record its own voice.
let appSpeaking = false;
export const setAppSpeaking = (value) => {
  appSpeaking = value;
};
export const isRecording = () => Boolean(activeRecorder);

const MIC_ERRORS = { NotAllowedError: 'mic_denied', NotFoundError: 'mic_missing', NotReadableError: 'mic_busy' };

/**
 * Records, converts and transcribes one answer.
 * phase: idle | starting | recording | processing; error is a code from i18n.
 */
export function useRecorder({ kind, maxSec, onTranscript }) {
  const { lang } = useT();
  const [phase, setPhase] = useState('idle');
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState(null);
  const [failures, setFailures] = useState(0);
  const [canRetry, setCanRetry] = useState(false);
  const recorderRef = useRef(null);
  const pendingAudio = useRef(null); // kept only until it is transcribed
  const timer = useRef(null);
  const requestRef = useRef(null);
  const generation = useRef(0); // bumps on reset, so late results are ignored

  const release = useCallback(() => {
    clearInterval(timer.current);
    const recorder = recorderRef.current;
    recorderRef.current = null;
    recorder?.stream.getTracks().forEach((track) => track.stop());
    if (activeRecorder === release) activeRecorder = null;
  }, []);

  const reset = useCallback(() => {
    generation.current += 1;
    requestRef.current?.abort();
    const recorder = recorderRef.current;
    if (recorder) {
      recorder.onstop = null;
      if (recorder.state !== 'inactive') recorder.stop();
    }
    release();
    pendingAudio.current = null;
    setPhase('idle');
    setSeconds(0);
    setError(null);
    setFailures(0);
    setCanRetry(false);
  }, [release]);

  useEffect(() => reset, [reset]);

  const fail = useCallback((code, { retry = false } = {}) => {
    setError(code);
    setFailures((count) => count + 1);
    setCanRetry(retry);
    setPhase('idle');
  }, []);

  const send = useCallback(async () => {
    const audio = pendingAudio.current;
    if (!audio) return;
    const mine = generation.current;
    setPhase('processing');
    setError(null);
    setCanRetry(false);

    const form = new FormData();
    form.append('kind', kind);
    form.append('lang', lang);
    form.append('audio', audio, 'speech.wav');
    requestRef.current = new AbortController();
    let response;
    let body;
    try {
      response = await fetch('/api/transcribe', { method: 'POST', body: form, signal: requestRef.current.signal });
      body = await response.json();
    } catch {
      if (mine === generation.current) fail('server_unreachable', { retry: true });
      return;
    }
    if (mine !== generation.current) return;
    if (!response.ok) {
      const code = body.error?.code;
      // These recordings can never succeed, so drop them and record afresh.
      const unusable = ['no_speech', 'bad_audio', 'too_long', 'too_large', 'speech_rejected'].includes(code);
      if (unusable) pendingAudio.current = null;
      fail(code ?? 'server_error', { retry: !unusable });
      return;
    }
    pendingAudio.current = null;
    setFailures(0);
    setPhase('idle');
    onTranscript(body.transcript);
  }, [kind, lang, fail, onTranscript]);

  const stop = useCallback(() => {
    clearInterval(timer.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (appSpeaking) {
      setError('app_speaking');
      return;
    }
    if (activeRecorder) {
      setError('other_recording');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      fail('mic_unsupported');
      return;
    }
    activeRecorder = release;
    const mine = generation.current;
    pendingAudio.current = null;
    setError(null);
    setCanRetry(false);
    setSeconds(0);
    setPhase('starting');

    let stream;
    let recorder;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (mine !== generation.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      recorder = new MediaRecorder(stream);
    } catch (micError) {
      stream?.getTracks().forEach((track) => track.stop());
      release();
      fail(MIC_ERRORS[micError.name] ?? 'mic_failed');
      return;
    }

    const pieces = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size) pieces.push(event.data);
    };
    recorder.onstop = async () => {
      release();
      setPhase('processing');
      try {
        const wav = await toWav(new Blob(pieces, { type: recorder.mimeType }));
        pieces.length = 0;
        if (mine !== generation.current) return;
        pendingAudio.current = wav;
      } catch {
        if (mine === generation.current) fail('save_failed');
        return;
      }
      await send();
    };
    recorderRef.current = recorder;
    recorder.start();
    setPhase('recording');

    const startedAt = Date.now();
    timer.current = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startedAt) / 1000);
      setSeconds(Math.min(elapsed, maxSec));
      if (elapsed >= maxSec) stop();
    }, 250);
  }, [fail, maxSec, release, send, stop]);

  // For when she moves on by typing: drops the old error and its audio.
  const dismissError = useCallback(() => {
    pendingAudio.current = null;
    setError(null);
    setCanRetry(false);
  }, []);

  return { phase, seconds, error, failures, canRetry, start, stop, retry: send, reset, dismissError };
}
