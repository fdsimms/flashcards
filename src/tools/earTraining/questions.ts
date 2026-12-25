/**
 * Ear training: hearing which step of the key a note is, and which chord, after something sets the key (a
 * short chord pattern, or chords like a song's). Ported from Tinpan, the owner's songwriting app
 * (fdsimms/songbook, src/core/ear.ts): the chords and how they're voiced are the same in both. The steps are the ones Tinpan had
 * when they were ported; it has since split them up and added inversions, 7ths and sus chords.
 * Everything that sounds is decided here as tones (`Sound`) and made into samples by synth.ts.
 *
 * Steps are written as numbers: "1" to "7", with "b" for a flat step, and a chord as its root's step with "m"
 * for minor ("6m"). A minor key counts from its own tonic, so its third is "b3".
 */

export type EarMode = 'notes' | 'chords';
export type Scale = 'major' | 'minor';
type Quality = 'major' | 'minor';

export interface EarStep {
  /** Stable across versions: it's in the card's tag (cards.ts), so a step keeps its own whatever its title or place becomes. */
  id: string;
  title: string;
  detail: string;
  scale: Scale;
  /** The answers this step asks about, lowest first. */
  choices: readonly string[];
  /** Notes or chords in each question. */
  length: number;
  /** What sets the key: the usual 1 4 5 1 pattern, or chords like a song's. */
  context: 'cadence' | 'song';
}

/** The twelve steps of the key, by semitones above 1. */
export const DEGREES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

const MAJOR_STEPS = ['1', '2', '3', '4', '5', '6', '7'];
const MINOR_STEPS = ['1', '2', 'b3', '4', '5', 'b6', 'b7'];

export const NOTE_STEPS: readonly EarStep[] = [
  { id: 'triad', title: '1, 3 and 5', detail: 'The notes of the 1 chord', scale: 'major', choices: ['1', '3', '5'], length: 1, context: 'cadence' },
  { id: 'one-to-five', title: '1 to 5', detail: 'Adds 2 and 4', scale: 'major', choices: ['1', '2', '3', '4', '5'], length: 1, context: 'cadence' },
  { id: 'scale', title: 'All seven notes', detail: 'The whole major scale', scale: 'major', choices: MAJOR_STEPS, length: 1, context: 'cadence' },
  { id: 'two', title: 'Two notes in a row', detail: 'Name both', scale: 'major', choices: MAJOR_STEPS, length: 2, context: 'cadence' },
  { id: 'three', title: 'Three notes in a row', detail: 'A short tune to name', scale: 'major', choices: MAJOR_STEPS, length: 3, context: 'cadence' },
  { id: 'minor', title: 'Minor keys', detail: 'b3, b6 and b7 in place of 3, 6 and 7', scale: 'minor', choices: MINOR_STEPS, length: 1, context: 'cadence' },
  { id: 'outside', title: 'Notes outside the key', detail: 'All twelve', scale: 'major', choices: DEGREES, length: 1, context: 'cadence' },
  { id: 'find-1', title: 'Find 1 yourself', detail: "The chords are like a song's, so you work out the key yourself", scale: 'major', choices: MAJOR_STEPS, length: 1, context: 'song' },
];

const MAJOR_CHORDS = ['1', '2m', '3m', '4', '5', '6m'];
const MINOR_CHORDS = ['1m', 'b3', '4m', '5m', '5', 'b6', 'b7'];

export const CHORD_STEPS: readonly EarStep[] = [
  { id: 'main', title: '1, 4 and 5', detail: 'The three main chords', scale: 'major', choices: ['1', '4', '5'], length: 1, context: 'cadence' },
  { id: 'six-minor', title: 'Adds 6m', detail: 'The minor chord most songs use', scale: 'major', choices: ['1', '4', '5', '6m'], length: 1, context: 'cadence' },
  { id: 'key', title: 'All six chords in the key', detail: 'Adds 2m and 3m', scale: 'major', choices: MAJOR_CHORDS, length: 1, context: 'cadence' },
  { id: 'four', title: 'Four chords in a row', detail: 'Name each one', scale: 'major', choices: MAJOR_CHORDS, length: 4, context: 'cadence' },
  { id: 'outside', title: 'Chords outside the key', detail: 'Adds b3, 4m, b6 and b7', scale: 'major', choices: [...MAJOR_CHORDS, 'b3', '4m', 'b6', 'b7'], length: 1, context: 'cadence' },
  { id: 'minor', title: 'Minor keys', detail: 'Counted from the minor chord', scale: 'minor', choices: MINOR_CHORDS, length: 1, context: 'cadence' },
  { id: 'find-key', title: 'Find the key yourself', detail: "The chords are like a song's. Find the key, then name four", scale: 'major', choices: MAJOR_CHORDS, length: 4, context: 'song' },
];

export const stepsOf = (mode: EarMode): readonly EarStep[] => (mode === 'notes' ? NOTE_STEPS : CHORD_STEPS);

// ==== Numbers ====

/** "6m" is a minor chord on 6, "b7" a major one on b7. Undefined when it isn't a number. */
export function parseNumber(label: string): { root: number; quality: Quality } | undefined {
  const m = /^(b?\d)(m)?$/.exec(label);
  const root = m ? DEGREES.indexOf(m[1]) : -1;
  return m && root >= 0 ? { root, quality: m[2] ? 'minor' : 'major' } : undefined;
}

/** How far above the lower 1 a note, or a chord's root ("7dim" too), is. */
export const semitonesOf = (label: string): number => Math.max(0, DEGREES.indexOf(/^b?\d/.exec(label)?.[0] ?? ''));

const MAJOR_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

/** "D", "F# minor": the key as a person would say it. */
export const keyName = (tonic: number, scale: Scale): string => (scale === 'minor' ? `${MINOR_NAMES[tonic]} minor` : MAJOR_NAMES[tonic]);

/** A chord's notes as semitones above its root. */
const SHAPE: Record<Quality, readonly number[]> = { major: [0, 4, 7], minor: [0, 3, 7] };

// ==== Questions ====

export interface EarTrainingQuestion {
  mode: EarMode;
  /** Which of `stepsOf(mode)` it's from. */
  step: number;
  /** Its place in the round, from 1: what tells it from the round's others. */
  n: number;
  /** The key's tonic as a pitch class (C is 0). */
  tonic: number;
  /** The right answers, one per note or chord. */
  answer: string[];
  /** For notes: each one's MIDI number, since a step can be in more than one octave. */
  midis: number[];
  /** Which of `SONG_CONTEXTS` sets the key, for the steps that use one; -1 for the usual pattern. */
  context: number;
}

/** A random number from 0 up to (not including) 1, so a test can pass a seeded one. */
export type Random = () => number;

const pick = <T>(xs: readonly T[], rand: Random): T => xs[Math.min(xs.length - 1, Math.floor(rand() * xs.length))];

function shuffled<T>(xs: readonly T[], rand: Random): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export const stepOf = (q: Pick<EarTrainingQuestion, 'mode' | 'step'>): EarStep => stepsOf(q.mode)[q.step];

/** How many questions a card asks. */
export const EAR_QUESTIONS = 8;

/**
 * The answers of a round, question by question. Each choice comes up as often as the others (one more or less when
 * they don't divide evenly), in an order that is only chance: never asking what the last few were would go round the
 * choices in one fixed order, so the next answer could be worked out without listening. No note or chord follows
 * itself inside a question, where the two would sound like one, and no answer comes three times running.
 */
export function roundAnswers(step: EarStep, count: number, rand: Random): string[][] {
  const total = count * step.length;
  const left = shuffled(step.choices, rand).map((label, i) => ({ label, count: Math.floor(total / step.choices.length) + (i < total % step.choices.length ? 1 : 0) }));
  const flat: string[] = [];
  for (let i = 0; i < total; i++) {
    const before = flat[i - 1];
    const barred = i % step.length > 0 || (step.length === 1 && before !== undefined && before === flat[i - 2]) ? before : undefined;
    // Drawn as if from a bag: a choice with more left in it is likelier.
    const bag = left.filter((x) => x.label !== barred).flatMap((x) => Array.from({ length: x.count }, () => x.label));
    const label = pick(bag.length ? bag : step.choices.filter((c) => c !== barred), rand);
    const from = left.find((x) => x.label === label);
    if (from) from.count = Math.max(0, from.count - 1);
    flat.push(label);
  }
  return Array.from({ length: count }, (_, q) => flat.slice(q * step.length, (q + 1) * step.length));
}

/** A question for these answers in the key of `tonic`. */
function questionOf(mode: EarMode, step: number, n: number, tonic: number, answer: string[], rand: Random): EarTrainingQuestion {
  const s = stepsOf(mode)[step];
  const base = tonicMidi(tonic);
  const midis: number[] = [];
  if (mode === 'notes') {
    for (const label of answer) {
      const at = base + semitonesOf(label);
      const last = midis[midis.length - 1];
      // The same step in another octave now and then, so it's the step that's heard and not one note; then each note as near the last as it goes.
      midis.push(last === undefined ? (at >= 64 && rand() < 0.35 ? at - 12 : at) : [at - 12, at, at + 12].reduce((a, b) => (Math.abs(b - last) < Math.abs(a - last) ? b : a)));
    }
  }
  return { mode, step, n, tonic, answer, midis, context: s.context === 'song' ? Math.floor(rand() * SONG_CONTEXTS.length) : -1 };
}

/** A card's questions for the day: `EAR_QUESTIONS` of its step, each in a key of its own. */
export function earRound(mode: EarMode, step: number, rand: Random = Math.random): EarTrainingQuestion[] {
  const keys = shuffled(Array.from({ length: 12 }, (_, i) => i), rand);
  return roundAnswers(stepsOf(mode)[step], EAR_QUESTIONS, rand).map((answer, i) => questionOf(mode, step, i + 1, keys[i % 12], answer, rand));
}

/**
 * The question again, later the same day, after a miss: in its place in the round, but in another key and only half the
 * time with the same answer. Asked just as it was, it would be answered from the line that said what it was.
 */
export function askEarAgain(q: EarTrainingQuestion, rand: Random = Math.random): EarTrainingQuestion {
  const s = stepOf(q);
  const tonic = pick(Array.from({ length: 12 }, (_, i) => i).filter((k) => k !== q.tonic), rand);
  const answer = rand() < 0.5 ? q.answer : roundAnswers(s, 1, rand)[0];
  return questionOf(q.mode, q.step, q.n, tonic, answer, rand);
}

const isWhole = (v: unknown, from: number, to: number): v is number => Number.isInteger(v) && (v as number) >= from && (v as number) <= to;

/** Whether `v` is a question this version can ask: one kept from a step that has changed since is dropped, not drawn wrongly. */
export function isEarTrainingQuestion(v: Record<string, unknown>): boolean {
  if (v.mode !== 'notes' && v.mode !== 'chords') return false;
  const steps = stepsOf(v.mode);
  if (!isWhole(v.step, 0, steps.length - 1) || !isWhole(v.n, 1, EAR_QUESTIONS) || !isWhole(v.tonic, 0, 11)) return false;
  const s = steps[v.step];
  return Array.isArray(v.answer) && v.answer.length === s.length && v.answer.every((a) => s.choices.includes(a as string))
    && Array.isArray(v.midis) && v.midis.length === (v.mode === 'notes' ? s.length : 0) && v.midis.every((m) => isWhole(m, 0, 127))
    && (s.context === 'song' ? isWhole(v.context, 0, SONG_CONTEXTS.length - 1) : v.context === -1);
}

/** Whether what was picked is the answer, every one of them where there are several. */
export const earRight = (q: Pick<EarTrainingQuestion, 'answer'>, picked: readonly string[]): boolean => q.answer.every((a, i) => picked[i] === a);

/** The first place answered wrong, or -1. With nothing picked (I don't know) there is none to compare. */
export const firstWrong = (q: Pick<EarTrainingQuestion, 'answer'>, picked: readonly string[]): number => q.answer.findIndex((a, i) => picked[i] !== undefined && picked[i] !== a);

// ==== Sounds ====

/** One note: a MIDI number, when it starts and how long it's held in seconds, and how loud (0 to 1). */
export interface Tone { midi: number; at: number; length: number; level: number }

export interface Sound {
  tones: Tone[];
  /** Seconds, with room for the last note to fall away. */
  duration: number;
}

/** The tonic is put between F#3 and F4, so the notes above it sit where a voice does. */
export function tonicMidi(tonic: number): number {
  const m = 60 + tonic;
  return m > 65 ? m - 12 : m;
}

/** Chords sit between G3 and E5, their bass between G2 and F#3. */
const CHORD_LOW = 55;
const CHORD_HIGH = 76;
const BASS_LOW = 43;
/** A gap left at the end of every note, so the same note played twice is heard as two. */
const GAP = 0.07;
const TAIL = 0.5;

const pitchClass = (n: number) => ((n % 12) + 12) % 12;

/**
 * A triad on `root` (a pitch class) voiced close to `previous` so the chords move smoothly, as a keyboard player
 * would; the first one sits around middle C. The bass plays the root, lower down.
 */
export function voiceChord(root: number, quality: Quality, previous: readonly number[] | undefined): { notes: number[]; bass: number } {
  const anchor = previous?.length ? previous.reduce((a, b) => a + b, 0) / previous.length : 64;
  const notes = SHAPE[quality].map((s) => {
    const pc = pitchClass(root + s);
    let best = -1;
    for (let m = CHORD_LOW; m <= CHORD_HIGH; m++) if (m % 12 === pc && (best < 0 || Math.abs(m - anchor) < Math.abs(best - anchor))) best = m;
    return best;
  }).sort((a, b) => a - b);
  let bass = BASS_LOW + pitchClass(root - BASS_LOW);
  if (bass >= notes[0]) bass -= 12;
  return { notes, bass };
}

/** Chords, as numbers in the key of `tonic`, one after another from `at`, `each` seconds apart. */
function chordTones(tonic: number, labels: readonly string[], at: number, each: number): { tones: Tone[]; end: number } {
  const tones: Tone[] = [];
  let previous: number[] | undefined;
  let t = at;
  for (const label of labels) {
    const chord = parseNumber(label);
    if (!chord) continue;
    const v = voiceChord(tonic + chord.root, chord.quality, previous);
    for (const midi of v.notes) tones.push({ midi, at: t, length: each - GAP, level: 0.45 });
    tones.push({ midi: v.bass, at: t, length: each - GAP, level: 0.6 });
    previous = v.notes;
    t += each;
  }
  return { tones, end: t };
}

const CADENCE: Record<Scale, readonly string[]> = { major: ['1', '4', '5', '1'], minor: ['1m', '4m', '5', '1m'] };

/** Chords like a song's, for the steps where the usual pattern doesn't set the key. None is 1 4 5 1. */
export const SONG_CONTEXTS: readonly (readonly string[])[] = [
  ['1', '5', '6m', '4'],
  ['6m', '4', '1', '5'],
  ['1', '6m', '4', '5'],
  ['4', '1', '5', '6m'],
  ['2m', '5', '1', '6m'],
  ['1', '4', '6m', '5'],
];

/** `tones` as something to play, with room for the last to fall away. */
const soundOf = (tones: Tone[]): Sound => ({ tones, duration: tones.reduce((end, t) => Math.max(end, t.at + t.length), 0) + TAIL });

/** The chords that set the question's key. */
function keyTones(q: EarTrainingQuestion): { tones: Tone[]; end: number } {
  const song = q.context >= 0;
  return chordTones(q.tonic, song ? SONG_CONTEXTS[q.context % SONG_CONTEXTS.length] : CADENCE[stepOf(q).scale], 0, song ? 0.55 : 0.6);
}

/** Seconds each note or chord asked about lasts: one alone, and each of several. */
const EACH: Record<EarMode, { alone: number; several: number }> = { notes: { alone: 1.2, several: 0.6 }, chords: { alone: 1.4, several: 1 } };

/** A note alone is louder than a chord's, which come four at a time. */
const NOTE_LEVEL = 0.9;
/** The breath between the key and what's asked. */
const BREATH = 0.45;

/** What plays when a question comes up: the key, a breath, then what's asked. */
export function questionSound(q: EarTrainingQuestion): Sound {
  const key = keyTones(q);
  const at = key.end + BREATH;
  const each = q.answer.length > 1 ? EACH[q.mode].several : EACH[q.mode].alone;
  const asked = q.mode === 'notes' ? q.midis.map((midi, i) => ({ midi, at: at + i * each, length: each - GAP, level: NOTE_LEVEL })) : chordTones(q.tonic, q.answer, at, each).tones;
  return soundOf([...key.tones, ...asked]);
}

/** The note `label` would have been at `place`, in the octave of the one asked there. */
const midiAt = (q: EarTrainingQuestion, label: string, place: number) => q.midis[place] - semitonesOf(q.answer[place]) + semitonesOf(label);

/** One step of the staircase on its own, for hearing it once the question is answered. `semitones` tells the high 1 from the low one. */
export function stepSound(q: EarTrainingQuestion, step: { label: string; semitones: number }): Sound {
  if (q.mode === 'chords') return soundOf(chordTones(q.tonic, [step.label], 0, EACH.chords.alone).tones);
  return soundOf([{ midi: midiAt(q, '1', q.answer.length - 1) + step.semitones, at: 0, length: EACH.notes.alone - GAP, level: NOTE_LEVEL }]);
}

/** What was picked at `place`, then the right one, a breath apart, for hearing the difference. */
export function compareSound(q: EarTrainingQuestion, picked: string, place: number): Sound {
  if (q.mode === 'notes') {
    return soundOf([midiAt(q, picked, place), q.midis[place]].map((midi, i) => ({ midi, at: i * 1.4, length: 1 - GAP, level: NOTE_LEVEL })));
  }
  return soundOf([picked, q.answer[place]].flatMap((label, i) => chordTones(q.tonic, [label], i * 1.6, 1.2).tones));
}

// ==== Words ====

/** What a question asks. */
export function askedText(q: EarTrainingQuestion): string {
  if (q.answer.length > 1) return q.mode === 'notes' ? 'Which notes are these?' : 'Which chords are these?';
  return q.mode === 'notes' ? 'Which note is this?' : 'Which chord is this?';
}

/** The answer and the key it was in: "6m in the key of D". */
export const answerInKey = (q: EarTrainingQuestion): string => `${answerText(q.answer)} in the key of ${keyName(q.tonic, stepOf(q).scale)}`;

/** The key it's in, or on a step where that's for the learner to find, how to. */
export const keyText = (q: EarTrainingQuestion): string => (q.context >= 0 ? 'Find 1 from the chords' : `In the key of ${keyName(q.tonic, stepOf(q).scale)}`);

/** A run of answers in a line: "1, 5, 6m, 4". */
export const answerText = (labels: readonly string[]): string => labels.join(', ');

/**
 * Why two chords are easy to mix up, when they are: they share two notes, and the bass is what tells them apart.
 * Undefined when they share fewer.
 */
export function mixUpText(right: string, picked: string): string | undefined {
  const a = parseNumber(right);
  const b = parseNumber(picked);
  if (!a || !b || right === picked) return undefined;
  const notes = (c: { root: number; quality: Quality }) => SHAPE[c.quality].map((s) => (c.root + s) % 12);
  const shared = notes(a).filter((n) => notes(b).includes(n)).length;
  return shared < 2 ? undefined : `${right} and ${picked} share two notes, so they're easy to mix up. Listen to the bass: ${right} has ${DEGREES[a.root]} at the bottom.`;
}
