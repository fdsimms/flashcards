/**
 * Ear training: hearing which step of the key a note is, and which chord, after something sets the key (a
 * short chord pattern, or chords like a song's). Ported from Tinpan, the owner's songwriting app
 * (fdsimms/songbook, src/core/ear.ts), so the steps, the chords and how they're voiced are the same in both.
 * Everything that sounds is decided here as tones (`Sound`) and made into samples by synth.ts.
 *
 * Steps are written as numbers: "1" to "7", with "b" for a flat step, and a chord as its root's step with "m"
 * for minor ("6m"). A minor key counts from its own tonic, so its third is "b3". A chord with another of its notes at the
 * bottom has that after a slash, "1/3", and a 7th or a sus chord its kind after the number, "4maj7", "2m7", "5sus4". The 7
 * of a major chord is raised, "5⁷", since "57" reads as fifty-seven.
 */

export type EarMode = 'notes' | 'chords';
export type Scale = 'major' | 'minor';
type Quality = 'major' | 'minor' | 'dim' | 'seven' | 'maj7' | 'm7' | 'sus4' | 'sus2';

/** Steps that go together, each building on the one before it. */
export type EarGroup = 'key' | 'row' | 'outside' | 'inversions' | 'sevenths' | 'sus' | 'minor' | 'find';

/**
 * Each group's heading, what its steps' titles end with that the heading says already (`listedTitle`), and the group it
 * builds on: its first step waits for the last one there, and for no other, so the rest are learned side by side.
 */
export const EAR_GROUPS: Record<EarGroup, { title: string; ending: string; after?: EarGroup }> = {
  key: { title: 'In the key', ending: '' },
  row: { title: 'In a row', ending: ' in a row', after: 'key' },
  outside: { title: 'Outside the key', ending: ' from outside the key', after: 'key' },
  inversions: { title: 'Inversions', ending: '', after: 'key' },
  sevenths: { title: '7ths', ending: '', after: 'key' },
  sus: { title: 'Sus chords', ending: '', after: 'key' },
  minor: { title: 'Minor keys', ending: ' in minor keys', after: 'key' },
  find: { title: 'No key given', ending: '', after: 'row' },
};

export interface EarStep {
  /** Stable across versions: it's in the card's tag (cards.ts), so a step keeps its own whatever its title or place becomes. */
  id: string;
  title: string;
  detail: string;
  group: EarGroup;
  scale: Scale;
  /** The answers this step asks about. */
  choices: readonly string[];
  /** The one of `choices` that's new here, asked more than the rest (`roundAnswers`). */
  adds?: string;
  /** Notes or chords in each question. */
  length: number;
  /** What sets the key: the usual 1 4 5 1 pattern, or chords like a song's. */
  context: 'cadence' | 'song';
}

/** The twelve steps of the key, by semitones above 1. */
export const DEGREES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7'];

const ONE_ANSWER = { length: 1, context: 'cadence' } as const;

/** One step for each of `adds`, on top of `known` and of those before it, so only one thing is ever new at a time. */
const addingOne = (group: EarGroup, scale: Scale, known: readonly string[], adds: readonly (Pick<EarStep, 'id' | 'title' | 'detail'> & { adds: string })[]): EarStep[] =>
  adds.map((s, i) => ({ ...s, ...ONE_ANSWER, group, scale, choices: [...known, ...adds.slice(0, i + 1).map((a) => a.adds)] }));

const MAJOR_NOTES = ['1', '2', '3', '4', '5', '6', '7'];

// An id that doesn't say what its step adds is from when a step added several at once: it's now the last of those, which asks the same.
export const NOTE_STEPS: readonly EarStep[] = [
  { id: 'triad', title: '1, 3 and 5', detail: 'The notes of the 1 chord', group: 'key', scale: 'major', choices: ['1', '3', '5'], ...ONE_ANSWER },
  ...addingOne('key', 'major', ['1', '3', '5'], [
    { id: 'adds-2', adds: '2', title: 'Adds 2', detail: 'Between 1 and 3' },
    { id: 'one-to-five', adds: '4', title: 'Adds 4', detail: 'A half step above 3' },
    { id: 'adds-6', adds: '6', title: 'Adds 6', detail: 'A whole step above 5' },
    { id: 'scale', adds: '7', title: 'Adds 7', detail: "A half step below 1. Now it's the whole major scale" },
  ]),
  { id: 'two', title: 'Two notes in a row', detail: 'Name both', group: 'row', scale: 'major', choices: MAJOR_NOTES, length: 2, context: 'cadence' },
  { id: 'three', title: 'Three notes in a row', detail: 'A short tune to name', group: 'row', scale: 'major', choices: MAJOR_NOTES, length: 3, context: 'cadence' },
  ...addingOne('minor', 'minor', ['1', '2', '4', '5'], [
    { id: 'minor-b3', adds: 'b3', title: 'Adds b3 in minor keys', detail: 'The first five notes of a minor key' },
    { id: 'minor-b6', adds: 'b6', title: 'Adds b6 in minor keys', detail: 'A half step above 5' },
    { id: 'minor', adds: 'b7', title: 'Adds b7 in minor keys', detail: "A whole step below 1. Now it's the whole minor scale" },
  ]),
  ...addingOne('outside', 'major', MAJOR_NOTES, [
    { id: 'outside-b7', adds: 'b7', title: 'Adds b7 from outside the key', detail: 'In major keys. Between 6 and 7' },
    { id: 'outside-b3', adds: 'b3', title: 'Adds b3 from outside the key', detail: 'Between 2 and 3' },
    { id: 'outside-b6', adds: 'b6', title: 'Adds b6 from outside the key', detail: 'Between 5 and 6' },
    { id: 'outside-b5', adds: 'b5', title: 'Adds b5 from outside the key', detail: 'Between 4 and 5' },
    { id: 'outside', adds: 'b2', title: 'Adds b2 from outside the key', detail: "Between 1 and 2. Now it's all twelve" },
  ]),
  { id: 'find-1', title: 'Find 1 yourself', detail: "The chords are like a song's, so you work out the key yourself", group: 'find', scale: 'major', choices: MAJOR_NOTES, length: 1, context: 'song' },
];

const MAJOR_CHORDS = ['1', '2m', '3m', '4', '5', '6m'];

export const CHORD_STEPS: readonly EarStep[] = [
  { id: 'main', title: '1, 4 and 5', detail: 'The three main chords', group: 'key', scale: 'major', choices: ['1', '4', '5'], ...ONE_ANSWER },
  ...addingOne('key', 'major', ['1', '4', '5'], [
    { id: 'six-minor', adds: '6m', title: 'Adds 6m', detail: 'The minor chord most songs use' },
    { id: 'adds-2m', adds: '2m', title: 'Adds 2m', detail: 'Shares two notes with 4' },
    { id: 'key', adds: '3m', title: 'Adds 3m', detail: "Now it's all six chords in the key" },
  ]),
  { id: 'two', title: 'Two chords in a row', detail: 'Name both', group: 'row', scale: 'major', choices: MAJOR_CHORDS, length: 2, context: 'cadence' },
  { id: 'four', title: 'Four chords in a row', detail: 'Name each one', group: 'row', scale: 'major', choices: MAJOR_CHORDS, length: 4, context: 'cadence' },
  ...addingOne('outside', 'major', MAJOR_CHORDS, [
    { id: 'outside-b7', adds: 'b7', title: 'Adds b7 from outside the key', detail: 'A major chord a whole step below 1' },
    { id: 'outside-4m', adds: '4m', title: 'Adds 4m from outside the key', detail: 'The 4 chord made minor' },
    { id: 'outside-b6', adds: 'b6', title: 'Adds b6 from outside the key', detail: 'A major chord a half step above 5' },
    { id: 'outside', adds: 'b3', title: 'Adds b3 from outside the key', detail: 'A major chord between 2m and 3m' },
  ]),
  // Each has the same note at the bottom as another chord in the key, so the bass alone never says which it is. 7dim is here for 5/7.
  ...addingOne('inversions', 'major', MAJOR_CHORDS, [
    { id: '1-over-3', adds: '1/3', title: 'Adds 1/3', detail: '1 with 3 at the bottom, like 3m' },
    { id: '7dim', adds: '7dim', title: 'Adds 7dim', detail: 'The last chord in the key, a diminished one' },
    { id: '5-over-7', adds: '5/7', title: 'Adds 5/7', detail: '5 with 7 at the bottom, like 7dim' },
    { id: '4-over-6', adds: '4/6', title: 'Adds 4/6', detail: '4 with 6 at the bottom, like 6m' },
    { id: '1-over-5', adds: '1/5', title: 'Adds 1/5', detail: '1 with 5 at the bottom, like 5' },
  ]),
  ...addingOne('sevenths', 'major', MAJOR_CHORDS, [
    { id: '5-7', adds: '5⁷', title: 'Adds 5⁷', detail: '5 with a 4 added' },
    { id: '4maj7', adds: '4maj7', title: 'Adds 4maj7', detail: '4 with a 3 added' },
    { id: '1maj7', adds: '1maj7', title: 'Adds 1maj7', detail: '1 with a 7 added' },
    { id: '2m7', adds: '2m7', title: 'Adds 2m7', detail: '2m with a 1 added' },
    { id: '6m7', adds: '6m7', title: 'Adds 6m7', detail: '6m with a 5 added' },
  ]),
  ...addingOne('sus', 'major', MAJOR_CHORDS, [
    { id: '5sus4', adds: '5sus4', title: 'Adds 5sus4', detail: '5 with 1 in place of 7' },
    { id: '1sus4', adds: '1sus4', title: 'Adds 1sus4', detail: '1 with 4 in place of 3' },
    { id: '1sus2', adds: '1sus2', title: 'Adds 1sus2', detail: '1 with 2 in place of 3' },
  ]),
  { id: 'minor-main', title: '1m, 4m and 5 in minor keys', detail: 'Counted from the minor chord', group: 'minor', scale: 'minor', choices: ['1m', '4m', '5'], ...ONE_ANSWER },
  ...addingOne('minor', 'minor', ['1m', '4m', '5'], [
    { id: 'minor-b6', adds: 'b6', title: 'Adds b6 in minor keys', detail: 'Shares two notes with 1m' },
    { id: 'minor-b7', adds: 'b7', title: 'Adds b7 in minor keys', detail: 'A major chord a whole step below 1m' },
    { id: 'minor-b3', adds: 'b3', title: 'Adds b3 in minor keys', detail: 'Shares two notes with 1m, too' },
    { id: 'minor', adds: '5m', title: 'Adds 5m in minor keys', detail: 'The 5 chord made minor' },
  ]),
  { id: 'find-key', title: 'Find the key yourself', detail: "The chords are like a song's. Find the key, then name four", group: 'find', scale: 'major', choices: MAJOR_CHORDS, length: 4, context: 'song' },
];

/** The step's title under its group's heading, without what the heading says: "Adds b7", not "Adds b7 from outside the key". */
export function listedTitle({ title, group }: Pick<EarStep, 'title' | 'group'>): string {
  const { ending } = EAR_GROUPS[group];
  return ending && title.endsWith(ending) ? title.slice(0, -ending.length) : title;
}

export const stepsOf = (mode: EarMode): readonly EarStep[] => (mode === 'notes' ? NOTE_STEPS : CHORD_STEPS);

// ==== Numbers ====

/** Each kind of chord: what's written after its root's step, and its notes as semitones above the root. */
const KINDS: Record<Quality, { written: string; notes: readonly number[] }> = {
  major: { written: '', notes: [0, 4, 7] },
  minor: { written: 'm', notes: [0, 3, 7] },
  dim: { written: 'dim', notes: [0, 3, 6] },
  seven: { written: '⁷', notes: [0, 4, 7, 10] },
  maj7: { written: 'maj7', notes: [0, 4, 7, 11] },
  m7: { written: 'm7', notes: [0, 3, 7, 10] },
  sus4: { written: 'sus4', notes: [0, 5, 7] },
  sus2: { written: 'sus2', notes: [0, 2, 7] },
};

/** A chord by number: its root and its lowest note as semitones above the tonic (the same one, unless it's an inversion), and its kind. */
interface Chord { root: number; quality: Quality; bass: number }

/** "6m" is a minor chord on 6, "b7" a major one on b7, "5⁷" a 5 with a 7th, "1/3" the 1 chord with 3 at the bottom. Undefined when it isn't a number. */
export function parseNumber(label: string): Chord | undefined {
  const m = /^(b?\d)([^/]*)(?:\/(b?\d))?$/.exec(label);
  if (!m) return undefined;
  const root = DEGREES.indexOf(m[1]);
  const bass = m[3] ? DEGREES.indexOf(m[3]) : root;
  const quality = (Object.keys(KINDS) as Quality[]).find((q) => KINDS[q].written === m[2]);
  return root >= 0 && bass >= 0 && quality ? { root, quality, bass } : undefined;
}

/** How far above the lower 1 a note, or a chord's root, is. */
export const semitonesOf = (label: string): number => Math.max(0, DEGREES.indexOf(/^b?\d/.exec(label)?.[0] ?? ''));

const MAJOR_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];

/** "D", "F# minor": the key as a person would say it. */
export const keyName = (tonic: number, scale: Scale): string => (scale === 'minor' ? `${MINOR_NAMES[tonic]} minor` : MAJOR_NAMES[tonic]);

// ==== Questions ====

export interface EarTrainingQuestion {
  mode: EarMode;
  /** The step it's from (`EarStep.id`), not its place, which changes when steps are added. */
  step: string;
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

export const stepOf = (q: Pick<EarTrainingQuestion, 'mode' | 'step'>): EarStep => stepsOf(q.mode).find((s) => s.id === q.step)!;

/** How many questions a card asks. */
export const EAR_QUESTIONS = 8;

/** How often each of `labels` comes up in `total`: as often as the others, with what's left over going to the first ones. */
const evenly = (labels: readonly string[], total: number) => labels.map((label, i) => ({ label, count: Math.floor(total / labels.length) + (i < total % labels.length ? 1 : 0) }));

/**
 * What a step is for: its new answer, then the chords already known with the same note at the bottom (3m for 1/3), since
 * telling those apart is the only way to know the new one by more than its bass. A note only has itself.
 */
export function newOnes({ adds, choices }: Pick<EarStep, 'adds' | 'choices'>): string[] {
  const low = adds === undefined ? undefined : parseNumber(adds)?.bass;
  return adds === undefined ? [] : [adds, ...choices.filter((c) => c !== adds && parseNumber(c)?.bass === low)];
}

/** The steps of the same group, of notes or of chords as it is. */
const stepsLike = (step: EarStep): readonly EarStep[] => [NOTE_STEPS, CHORD_STEPS].find((steps) => steps.includes(step))!.filter((s) => s.group === step.group);

/**
 * How often each answer comes up in a round of `total`. Asked as often as the rest, a new one would come up once at most
 * among eleven, so what the step is for gets three questions, and one more for each chord it's told apart from. The rest of
 * the round is the others, with what its group added earlier twice as likely: the last step of a group stands for all of it
 * once it's known (`earCoverable`).
 */
function answerCounts(step: EarStep, total: number, rand: Random): { label: string; count: number }[] {
  const [adds, ...alike] = newOnes(step);
  if (adds === undefined) return evenly(shuffled(step.choices, rand), total);
  const news = evenly([adds, ...shuffled(alike, rand)], alike.length + 3);
  const rest = step.choices.filter((c) => c !== adds && !alike.includes(c));
  const family = stepsLike(step).map((s) => s.adds);
  const drawn: string[] = [];
  while (drawn.length < rest.length) drawn.push(pick(rest.filter((c) => !drawn.includes(c)).flatMap((c) => (family.includes(c) ? [c, c] : [c])), rand));
  return [...news, ...evenly(drawn, total - alike.length - 3)];
}

/**
 * The answers of a round, question by question (`answerCounts`), in an order that is only chance: never asking what the last
 * few were would go round the choices in one fixed order, so the next answer could be worked out without listening. No note
 * or chord follows itself inside a question, where the two would sound like one, and no answer comes three times running.
 */
export function roundAnswers(step: EarStep, rand: Random): string[][] {
  const total = EAR_QUESTIONS * step.length;
  const left = answerCounts(step, total, rand);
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
  return Array.from({ length: EAR_QUESTIONS }, (_, q) => flat.slice(q * step.length, (q + 1) * step.length));
}

/** A question for these answers in the key of `tonic`. */
function questionOf(mode: EarMode, s: EarStep, n: number, tonic: number, answer: string[], rand: Random): EarTrainingQuestion {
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
  return { mode, step: s.id, n, tonic, answer, midis, context: s.context === 'song' ? Math.floor(rand() * SONG_CONTEXTS.length) : -1 };
}

/** A card's questions for the day: `EAR_QUESTIONS` of the step at `place` in `stepsOf(mode)`, each in a key of its own. */
export function earRound(mode: EarMode, place: number, rand: Random = Math.random): EarTrainingQuestion[] {
  const step = stepsOf(mode)[place];
  const keys = shuffled(Array.from({ length: 12 }, (_, i) => i), rand);
  return roundAnswers(step, rand).map((answer, i) => questionOf(mode, step, i + 1, keys[i % 12], answer, rand));
}

/**
 * The question again, later the same day, after a miss: in its place in the round, but in another key and only half the
 * time with the same answer. Asked just as it was, it would be answered from the line that said what it was.
 */
export function askEarAgain(q: EarTrainingQuestion, rand: Random = Math.random): EarTrainingQuestion {
  const s = stepOf(q);
  const tonic = pick(Array.from({ length: 12 }, (_, i) => i).filter((k) => k !== q.tonic), rand);
  const answer = rand() < 0.5 ? q.answer : roundAnswers(s, rand)[0];
  return questionOf(q.mode, s, q.n, tonic, answer, rand);
}

const isWhole = (v: unknown, from: number, to: number): v is number => Number.isInteger(v) && (v as number) >= from && (v as number) <= to;

/** Whether `v` is a question this version can ask: one kept from a step that has changed since is dropped, not drawn wrongly. */
export function isEarTrainingQuestion(v: Record<string, unknown>): boolean {
  if (v.mode !== 'notes' && v.mode !== 'chords') return false;
  const s = stepsOf(v.mode).find((x) => x.id === v.step);
  if (!s || !isWhole(v.n, 1, EAR_QUESTIONS) || !isWhole(v.tonic, 0, 11)) return false;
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
 * A chord on `root` (a pitch class) voiced close to `previous` so the chords move smoothly, as a keyboard player
 * would; the first one sits around middle C. The bass plays `low` (a pitch class: the root, unless it's an inversion), lower down.
 */
export function voiceChord(root: number, quality: Quality, low: number, previous: readonly number[] | undefined): { notes: number[]; bass: number } {
  const anchor = previous?.length ? previous.reduce((a, b) => a + b, 0) / previous.length : 64;
  const notes = KINDS[quality].notes.map((s) => {
    const pc = pitchClass(root + s);
    let best = -1;
    for (let m = CHORD_LOW; m <= CHORD_HIGH; m++) if (m % 12 === pc && (best < 0 || Math.abs(m - anchor) < Math.abs(best - anchor))) best = m;
    return best;
  }).sort((a, b) => a - b);
  let bass = BASS_LOW + pitchClass(low - BASS_LOW);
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
    const v = voiceChord(tonic + chord.root, chord.quality, tonic + chord.bass, previous);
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
 * Why two chords are easy to mix up, when they are, and what to listen to: the bass when it's what tells them apart, or
 * when both have the same one, the note one adds or the notes over it. Undefined when they share neither the bass nor two notes.
 */
export function mixUpText(right: string, picked: string): string | undefined {
  const a = parseNumber(right);
  const b = parseNumber(picked);
  if (!a || !b || right === picked) return undefined;
  const notes = (c: Chord) => KINDS[c.quality].notes.map((s) => (c.root + s) % 12);
  /** The notes `c` has that `other` doesn't. */
  const only = (c: Chord, other: Chord) => notes(c).filter((n) => !notes(other).includes(n)).map((n) => DEGREES[n]);
  const bottom = DEGREES[a.bass];
  const own = only(a, b);
  const theirs = only(b, a);
  if (a.bass === b.bass) {
    if (own.length && theirs.length) return `${right} and ${picked} both have ${bottom} at the bottom. Listen to the notes over it: ${right} has ${own.join(' and ')} where ${picked} has ${theirs.join(' and ')}.`;
    return own.length ? `${right} is ${picked} with a ${own.join(' and ')} added. Listen for the extra note.` : `${picked} is ${right} with a ${theirs.join(' and ')} added. Listen for the extra note.`;
  }
  const shared = notes(a).length - own.length;
  if (shared < 2) return undefined;
  const alike = own.length || theirs.length ? `share ${shared > 2 ? 'three' : 'two'} notes, so they're easy to mix up` : 'have the same three notes';
  return `${right} and ${picked} ${alike}. Listen to the bass: ${right} has ${bottom} at the bottom.`;
}
