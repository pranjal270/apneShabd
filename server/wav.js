// Minimal handling of 16-bit PCM mono WAV, the only format the browser sends.
// Sarvam's synchronous speech-to-text accepts at most 30 s per request, so longer
// recordings are cut at quiet points before they are sent.

export const FRAME_SEC = 0.02;
// A frame louder than this (RMS, full scale = 1) counts as sound.
const SOUND_RMS = 0.006;
// Fewer loud frames than this (0.3 s in total) is treated as "no speech".
const MIN_SOUND_FRAMES = 15;

export class WavError extends Error {}

/** Returns { sampleRate, samples: Int16Array }. */
export function parseWav(buffer) {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') {
    throw new WavError('Not a WAV file');
  }
  let offset = 12;
  let format = null;
  while (offset + 8 <= buffer.length) {
    const id = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === 'fmt ' && start + 16 <= buffer.length) {
      format = {
        audioFormat: buffer.readUInt16LE(start),
        channels: buffer.readUInt16LE(start + 2),
        sampleRate: buffer.readUInt32LE(start + 4),
        bitsPerSample: buffer.readUInt16LE(start + 14),
      };
    } else if (id === 'data') {
      if (!format || format.audioFormat !== 1 || format.channels !== 1 || format.bitsPerSample !== 16) {
        throw new WavError('Expected 16-bit PCM mono WAV');
      }
      if (format.sampleRate < 8000 || format.sampleRate > 48000) {
        throw new WavError('Unsupported sample rate');
      }
      const length = Math.floor(Math.min(size, buffer.length - start) / 2);
      const samples = new Int16Array(length);
      for (let i = 0; i < length; i += 1) samples[i] = buffer.readInt16LE(start + i * 2);
      return { sampleRate: format.sampleRate, samples };
    }
    offset = start + size + (size % 2);
  }
  throw new WavError('WAV file has no audio data');
}

export function encodeWav(samples, sampleRate) {
  const buffer = Buffer.alloc(44 + samples.length * 2);
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + samples.length * 2, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i += 1) buffer.writeInt16LE(samples[i], 44 + i * 2);
  return buffer;
}

function frameEnergies(samples, sampleRate) {
  const size = Math.round(sampleRate * FRAME_SEC);
  const energies = [];
  for (let start = 0; start < samples.length; start += size) {
    const end = Math.min(start + size, samples.length);
    let sum = 0;
    for (let i = start; i < end; i += 1) {
      const v = samples[i] / 32768;
      sum += v * v;
    }
    energies.push(Math.sqrt(sum / (end - start)));
  }
  return energies;
}

export function hasSound(samples, sampleRate, minFrames = MIN_SOUND_FRAMES) {
  let loud = 0;
  for (const energy of frameEnergies(samples, sampleRate)) {
    if (energy > SOUND_RMS) loud += 1;
    if (loud >= minFrames) return true;
  }
  return false;
}

/**
 * Cuts audio into pieces no longer than maxSec. Each cut is placed in the quietest
 * 0.3 s found between minSec and maxSec, so words are unlikely to be split.
 */
export function splitAtQuietPoints(samples, sampleRate, { minSec = 18, maxSec = 28 } = {}) {
  const maxLength = Math.floor(maxSec * sampleRate);
  const frameSize = Math.round(sampleRate * FRAME_SEC);
  const windowFrames = 15;
  const chunks = [];
  let start = 0;
  while (samples.length - start > maxLength) {
    const searchStart = start + Math.floor(minSec * sampleRate);
    const energies = frameEnergies(samples.subarray(searchStart, start + maxLength), sampleRate);
    let bestFrame = 0;
    let bestSum = Infinity;
    for (let i = 0; i + windowFrames <= energies.length; i += 1) {
      let sum = 0;
      for (let j = i; j < i + windowFrames; j += 1) sum += energies[j];
      // "<=" prefers the latest of equally quiet points, giving fewer chunks.
      if (sum <= bestSum) {
        bestSum = sum;
        bestFrame = i;
      }
    }
    const cut = searchStart + (bestFrame + Math.floor(windowFrames / 2)) * frameSize;
    chunks.push(samples.subarray(start, cut));
    start = cut;
  }
  chunks.push(samples.subarray(start));
  return chunks;
}
