/**
 * The simulated learner: how a word, a sentence pattern or an ending is learned and forgotten, how long an answer
 * takes, and when two words get mixed up. Nothing here knows about FSRS or Franki. If the learner forgot the way
 * FSRS predicts, Franki's schedule would look right by construction.
 *
 * Every rule's source, and which numbers are only assumptions, are in sim/README.md ("The learner's rules").
 */

/** Who is learning. Swap this to run the same study with somebody else. */
export interface LearnerProfile {
  name: string;
  /** How well things stick, against an average learner's 0: higher remembers more. */
  memory: number;
  /** How much words differ in how easy they are for this learner (a standard deviation). */
  spread: number;
  /** Time an answer takes, against the experienced learner the times were measured on (1). */
  slowness: number;
  /** How much a word an English speaker can guess is helped. */
  cognate: number;
  /** How much each lately learned near twin gets in a word's way. */
  interference: number;
  /** The share of days with no study at all. */
  daysOff: number;
}

/** Someone who speaks English, has never learned a Slavic language and has never used flashcards. */
export const BEGINNER: LearnerProfile = { name: 'beginner', memory: -0.55, spread: 0.6, slowness: 1.3, cognate: 0.5, interference: 0.1, daysOff: 0 };

/** Someone who remembers as well as the average person whose reviews FSRS's default weights were fitted to. */
export const AVERAGE: LearnerProfile = { ...BEGINNER, name: 'average', memory: 0 };

const DAY = 86_400;
/**
 * Pavlik & Anderson's activation model of vocabulary memory: each time something is studied leaves a trace that fades as
 * a power of time, and a trace laid down while the thing is still fresh in mind fades faster, which is what makes spaced
 * practice worth more than cramming. The form is theirs. The four numbers are fitted here (README, "Fitting").
 */
const DECAY_FLOOR = 0.16;
const DECAY_FRESH = 0.06;
/** Recall is even odds at this activation. */
const THRESHOLD = -1.2;
/** How sharply recall turns on activation. */
const NOISE = 0.4;
/** Time away from study counts for this much of time spent studying: a day of living interferes less than a day of drilling. */
const AWAY = 0.01;
/** Within this long of a study it's still the same sitting. */
const SITTING = 3600;

interface Trace { at: number; decay: number; weight: number }

/** One thing remembered in one direction. */
export class Memory {
  private traces: Trace[] = [];
  /** `ease`: how much easier than average it is (a cognate, a short common word). `fade`: how fast it fades against normal. */
  constructor(private readonly ease: number, private readonly fade = 1) {}

  get studied(): boolean { return this.traces.length > 0; }
  get times(): number { return this.traces.length; }

  activation(now: number): number {
    let sum = 0;
    for (const t of this.traces) {
      const age = Math.max(1, now - t.at);
      const felt = age <= SITTING ? age : SITTING + (age - SITTING) * AWAY;
      sum += t.weight * felt ** -t.decay;
    }
    return sum > 0 ? this.ease + Math.log(sum) : Number.NEGATIVE_INFINITY;
  }

  /** The chance of recalling it now. `against`: how much something in the way takes off. */
  recall(now: number, against = 0): number {
    const m = this.activation(now) - against;
    return m === Number.NEGATIVE_INFINITY ? 0 : 1 / (1 + Math.exp((THRESHOLD - m) / NOISE));
  }

  /** Studies it once. `weight` is how much it counts: 1 for a card's answer, less for meeting it in passing. */
  study(now: number, weight = 1): void {
    const fresh = Math.min(3, Math.exp(this.activation(now)));
    this.traces.push({ at: now, decay: this.fade * (DECAY_FLOOR + DECAY_FRESH * fresh), weight });
    // The oldest of a much-studied thing's traces are folded together, so months of practice stay quick to add up.
    if (this.traces.length > 40) {
      const [a, b, ...rest] = this.traces;
      this.traces = [{ at: b.at, decay: Math.max(a.decay, b.decay), weight: a.weight + b.weight }, ...rest];
    }
  }
}

/** Which way a word is asked: seen (word to meaning), said (meaning to word) or heard. */
export type Way = 'see' | 'say' | 'hear';

/** What studying a word one way does for knowing it the others (Griffin & Harley 1996; Webb 2009). Assumed sizes. */
const CARRIES: Record<Way, Record<Way, number>> = {
  see: { see: 1, say: 0.3, hear: 0.4 },
  say: { see: 0.6, say: 1, hear: 0.4 },
  hear: { see: 0.5, say: 0.3, hear: 1 },
};
/** Saying a word is harder than recognizing it, and what's learned that way fades a little slower (Schneider, Healy & Bourne 2002). */
const HARDER: Record<Way, number> = { see: 0, say: -0.3, hear: -0.1 };
const FADE: Record<Way, number> = { see: 1, say: 0.92, hear: 1 };

/** A random source with a seed, so a run gives the same answers every time. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A normally distributed number with mean 0 and deviation 1. */
export const normal = (random: () => number): number => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

/** The same number for the same text every run, so a word is as hard in one run as in another. */
export function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

export interface WordTraits { id: string; cognate: boolean; set?: string }

/** Lately learned: a near twin met longer ago than this is no longer in the way. */
const TWIN_DAYS = 7;
const MOST_TWINS = 4;

export class Learner {
  private readonly words = new Map<string, Record<Way, Memory>>();
  private readonly patterns = new Map<string, Memory>();
  private readonly traits = new Map<string, WordTraits>();
  /** When each word of a set was first met. */
  private readonly met = new Map<string, Map<string, number>>();
  /** Answers where a near twin was given instead. */
  mixups = 0;

  constructor(readonly profile: LearnerProfile, readonly random: () => number) {}

  meets(word: WordTraits): void { this.traits.set(word.id, word); }

  private word(id: string): Record<Way, Memory> {
    let found = this.words.get(id);
    if (!found) {
      const t = this.traits.get(id);
      // The word's own ease comes from its id, not the run's random source, so every arm meets the same words.
      const ease = this.profile.memory + normal(seeded(hash(id))) * this.profile.spread + (t?.cognate ? this.profile.cognate : 0);
      found = { see: new Memory(ease + HARDER.see, FADE.see), say: new Memory(ease + HARDER.say, FADE.say), hear: new Memory(ease + HARDER.hear, FADE.hear) };
      this.words.set(id, found);
    }
    return found;
  }

  /** How much words of the same kind learned lately get in this one's way (Tinkham 1997; Waring 1997). */
  private twins(id: string, now: number): number {
    const set = this.traits.get(id)?.set;
    const others = set ? this.met.get(set) : undefined;
    if (!others) return 0;
    let n = 0;
    for (const [other, at] of others) if (other !== id && now - at < TWIN_DAYS * DAY) n++;
    return Math.min(n, MOST_TWINS) * this.profile.interference;
  }

  /** The chance of knowing a word now. One never studied can still be guessed when it looks like English. */
  knows(id: string, way: Way, now: number): number {
    const guess = this.traits.get(id)?.cognate ? (way === 'say' ? 0.1 : 0.5) : 0;
    const known = this.words.get(id)?.[way].recall(now, this.twins(id, now)) ?? 0;
    return Math.max(guess, known);
  }

  setOf(id: string): string | undefined { return this.traits.get(id)?.set; }
  hasStudied(id: string): boolean { return this.words.has(id); }

  /** Answers a card on a word, then sees the answer, which studies it either way. */
  answersWord(id: string, way: Way, now: number): boolean {
    const p = this.knows(id, way, now);
    const right = this.random() < p;
    const against = this.twins(id, now);
    // A miss the learner would have got with nothing in the way is a mix-up.
    const alone = this.words.get(id)?.[way].recall(now) ?? 0;
    if (!right && against > 0 && this.random() < (alone - p) / Math.max(1 - p, 1e-9)) this.mixups++;
    this.studiesWord(id, way, now, 1);
    return right;
  }

  studiesWord(id: string, way: Way, now: number, weight: number): void {
    const w = this.word(id);
    const carried = CARRIES[way];
    for (const other of ['see', 'say', 'hear'] as const) w[other].study(now, weight * carried[other]);
    const set = this.traits.get(id)?.set;
    if (set) {
      const group = this.met.get(set) ?? this.met.set(set, new Map()).get(set)!;
      if (!group.has(id)) group.set(id, now);
    }
  }

  private pattern(id: string): Memory {
    let found = this.patterns.get(id);
    if (!found) this.patterns.set(id, found = new Memory(this.profile.memory + PATTERN_EASE + normal(seeded(hash(id))) * this.profile.spread, FADE.say));
    return found;
  }

  /** The chance of getting a pattern right (its word order and its ending): `say:like`, `understand:like`, a card's own fact. */
  knowsPattern(id: string, now: number): number { return this.patterns.get(id)?.recall(now) ?? 0; }
  studiesPattern(id: string, now: number, weight = 1): void { this.pattern(id).study(now, weight); }
}

/**
 * A pattern is harder than a word: one good answer about "Nie mam kawy" isn't the genitive learned. Practice makes it
 * quicker and surer along a curve that flattens (DeKeyser 1997), which the traces above give without a rule of its own.
 */
const PATTERN_EASE = -0.5;
