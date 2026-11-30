import { useCallback, useEffect, useRef, useState } from 'react';
import { toWav } from './audio.js';

// Only one recorder may use the microphone at a time.
let activeRecorder = null;
// The app must never record its own voice.
let appSpeaking = false;
export const setAppSpeaking = (value) => {
  appSpeaking = value;
};
export const isRecording = () => Boolean(activeRecorder);

const MIC_MESSAGES = {
  NotAllowedError: 'Mic ki permission nahi mili. Browser settings mein mic allow karein.',
  NotFoundError: 'Koi mic nahi mila. Mic connect karke dobara try karein.',
  NotReadableError: 'Mic kisi aur app mein busy hai.',
};

/**
 * Records, converts and transcribes one answer.
 * phase: idle | starting | recording | processing
 */
export function useRecorder({ kind, maxSec, onTranscript }) {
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

  const fail = useCallback((message, { retry = false } = {}) => {
    setError(message);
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
    form.append('audio', audio, 'speech.wav');
    requestRef.current = new AbortController();
    let response;
    let body;
    try {
      response = await fetch('/api/transcribe', { method: 'POST', body: form, signal: requestRef.current.signal });
      body = await response.json();
    } catch {
      if (mine === generation.current) fail('Server tak connect nahi ho paya. Retry karein.', { retry: true });
      return;
    }
    if (mine !== generation.current) return;
    if (!response.ok) {
      const code = body.error?.code;
      // These recordings can never succeed, so drop them and record afresh.
      const unusable = ['no_speech', 'bad_audio', 'too_long', 'too_large', 'speech_rejected'].includes(code);
      if (unusable) pendingAudio.current = null;
      fail(body.error?.message ?? 'Kuch gadbad ho gayi.', { retry: !unusable });
      return;
    }
    pendingAudio.current = null;
    setFailures(0);
    setPhase('idle');
    onTranscript(body.transcript);
  }, [kind, fail, onTranscript]);

  const stop = useCallback(() => {
    clearInterval(timer.current);
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }, []);

  const start = useCallback(async () => {
    if (appSpeaking) {
      setError('App abhi bol raha hai. Awaaz khatam hone dein ya “Rokiye” dabayein.');
      return;
    }
    if (activeRecorder) {
      setError('Pehle doosri recording rokiye.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      fail('Is browser mein recording nahi chalti. localhost ya HTTPS par naya browser use karein.');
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
      fail(MIC_MESSAGES[micError.name] ?? 'Mic start nahi ho paya.');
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
        if (mine === generation.current) fail('Recording save nahi hui. Dobara boliye.');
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
