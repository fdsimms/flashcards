/**
 * Brings a take of your own voice (Record yourself, a line said in Situations) to the loudness the cards'
 * recordings are made at, so Yours and Compare can be heard without turning the phone up for one and down for
 * the other. A phone held at arm's length records a voice far quieter than a recording is mastered, and a player
 * can't go over full volume, so the samples themselves are raised. Pure, so it's tested; src/ui/levelTake.ts
 * reads and writes the files. Nothing here judges how it sounded.
 */

/** A take as mono samples, -1 to 1. */
export interface Take {
  rate: number;
  samples: Float32Array;
}

/** Where a take's speech ends up, in dB below full scale: the recordings' -16 LUFS (server/speech/loudness.py), near enough for one voice. */
const TARGET_DB = -16;
/** The most a take is raised: past this it's the room being turned up, not a voice. */
const MOST_DB = 36;
/** Nothing here was speech: left as it is. */
const SILENCE_DB = -65;
/** No sample goes over this once raised, so nothing distorts. */
const CEILING = 0.89;
/** Loudness is taken over windows this long, a quarter apart, as broadcast loudness is. */
const WINDOW_S = 0.4;
/** A window this far under the loud ones is a pause, and doesn't count toward how loud the voice is. */
const PAUSE_DB = 10;
/** How far either side of a peak the limiter eases down and back. */
const EASE_S = 0.005;

const toDb = (power: number) => 10 * Math.log10(power + 1e-12);

/** How loud the speech in a take is, pauses left out; -Infinity when there's nothing in it. */
export function speechDb({ rate, samples }: Take): number {
  const step = Math.max(1, Math.round((rate * WINDOW_S) / 4));
  const steps: number[] = [];
  for (let at = 0; at < samples.length; at += step) {
    const end = Math.min(samples.length, at + step);
    let sum = 0;
    for (let i = at; i < end; i++) sum += samples[i] * samples[i];
    steps.push(sum / (end - at));
  }
  if (!steps.length) return -Infinity;
  const windows: number[] = [];
  for (let i = 0; i < Math.max(1, steps.length - 3); i++) {
    const part = steps.slice(i, i + 4);
    windows.push(part.reduce((a, b) => a + b, 0) / part.length);
  }
  const heard = windows.filter((p) => toDb(p) > SILENCE_DB);
  if (!heard.length) return -Infinity;
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const gate = toDb(mean(heard)) - PAUSE_DB;
  return toDb(mean(heard.filter((p) => toDb(p) > gate)));
}

/** The take raised to the recordings' loudness (or brought down to it), its peaks held under the ceiling. */
export function leveled(take: Take): Take {
  const { rate, samples } = take;
  const db = speechDb(take);
  if (!Number.isFinite(db) || !samples.length) return take;
  const gain = 10 ** (Math.min(MOST_DB, TARGET_DB - db) / 20);

  // What each short block may be raised by, at most, so its loudest sample stays under the ceiling. The least of a
  // block and its neighbors, then averaged over the same reach, eases into a peak and back with no click.
  const block = Math.max(1, Math.round((rate * EASE_S) / 4));
  const allowed: number[] = [];
  for (let at = 0; at < samples.length; at += block) {
    let peak = 0;
    for (let i = at; i < Math.min(samples.length, at + block); i++) peak = Math.max(peak, Math.abs(samples[i]));
    allowed.push(peak * gain > CEILING ? CEILING / peak : gain);
  }
  const REACH = 4;
  const least = allowed.map((_, i) => Math.min(...allowed.slice(Math.max(0, i - REACH), i + REACH + 1)));
  const eased = least.map((_, i) => {
    const near = least.slice(Math.max(0, i - REACH + 1), i + REACH);
    return near.reduce((a, b) => a + b, 0) / near.length;
  });

  const out = new Float32Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    // Between one block's middle and the next's, so the gain never steps.
    const at = (i + 0.5) / block - 0.5;
    const from = Math.max(0, Math.floor(at));
    const to = Math.min(eased.length - 1, from + 1);
    const g = eased[from] + (eased[to] - eased[from]) * Math.min(1, Math.max(0, at - from));
    out[i] = Math.max(-CEILING, Math.min(CEILING, samples[i] * g));
  }
  return { rate, samples: out };
}

const PCM = 1;
const FLOAT = 3;
const EXTENSIBLE = 0xfffe;

/**
 * A WAV file's sound, its channels folded to one: 16-bit, 24-bit or 32-bit whole numbers, or 32-bit floats, which
 * is what the speech recognizer and the recorder leave. Null for anything else. Apple puts chunks of padding before
 * the sound, so each chunk is stepped over by its own length.
 */
export function readWav(bytes: Uint8Array): Take | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return null;
  let format: { kind: number; channels: number; rate: number; bits: number } | null = null;
  for (let at = 12; at + 8 <= bytes.length;) {
    const id = tag(at);
    const size = view.getUint32(at + 4, true);
    const body = at + 8;
    if (id === 'fmt ' && body + 16 <= bytes.length) {
      const kind = view.getUint16(body, true);
      format = {
        // The extensible form says which kind it really is in the first two bytes of its long id.
        kind: kind === EXTENSIBLE && size >= 26 && body + 26 <= bytes.length ? view.getUint16(body + 24, true) : kind,
        channels: view.getUint16(body + 2, true),
        rate: view.getUint32(body + 4, true),
        bits: view.getUint16(body + 14, true),
      };
    } else if (id === 'data') {
      return format ? soundOf(view, body, Math.min(size, bytes.length - body), format) : null;
    }
    // A chunk of an odd length has a byte of padding after it.
    at = body + size + (size % 2);
  }
  return null;
}

function soundOf(view: DataView, start: number, length: number, f: { kind: number; channels: number; rate: number; bits: number }): Take | null {
  const read = f.kind === FLOAT && f.bits === 32 ? (at: number) => view.getFloat32(at, true)
    : f.kind === PCM && f.bits === 16 ? (at: number) => view.getInt16(at, true) / 0x8000
    : f.kind === PCM && f.bits === 24 ? (at: number) => ((view.getInt8(at + 2) << 16) | view.getUint16(at, true)) / 0x800000
    : f.kind === PCM && f.bits === 32 ? (at: number) => view.getInt32(at, true) / 0x80000000
    : null;
  if (!read || !f.channels || !f.rate) return null;
  const width = f.bits / 8;
  const frame = width * f.channels;
  const samples = new Float32Array(Math.floor(length / frame));
  for (let i = 0; i < samples.length; i++) {
    let sum = 0;
    for (let ch = 0; ch < f.channels; ch++) sum += read(start + i * frame + ch * width);
    const value = sum / f.channels;
    samples[i] = Number.isFinite(value) ? value : 0;
  }
  return { rate: f.rate, samples };
}

/** The take as a 16-bit mono WAV file. */
export function writeWav({ rate, samples }: Take): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const tag = (at: number, text: string) => { for (let i = 0; i < 4; i++) bytes[at + i] = text.charCodeAt(i); };
  tag(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, PCM, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) view.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 0x7fff), true);
  return bytes;
}
