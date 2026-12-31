import { CONSONANTS } from '../tools/thai/letters';
import { toneOf, toneOfRoman, type Tone, type ToneClass, type ToneMark } from '../tools/thai/script';
import type { ToneSpan } from './toneColors';

/**
 * Thai consonant classes for coloring a word on a card's answer: the consonant that starts each
 * syllable, in the class that sets the syllable's tone (Reading the script's colors, letters.ts).
 * A ห or อ that leads (หญิง, อย่า) is colored with it, and a low consonant led by the syllable
 * before it (ขนม, ตลาด) takes the leader's class.
 *
 * Thai is written without breaks between syllables, so the word is split by trying each way of
 * cutting it into as many syllables as its Transliteration has, and working out each syllable's tone
 * from its letters with the same rule as Reading the script (`toneOf`). A word is colored only when
 * some split gives every syllable the tone its romanization carries, and every split that does
 * colors the same letters the same way. Anything else (a loanword said against its spelling,
 * ดอลลาร์; a ๆ; a romanization with a slash) stays plain, so a word is never colored wrong.
 * Display only, never an input to anything. Pure, so it's tested.
 */

export interface ClassSpan { text: string; cls?: ToneClass }

const CLASS = new Map(CONSONANTS.map((c) => [c.letter, c.cls]));
const FINAL = new Map(CONSONANTS.map((c) => [c.letter, c.final]));
/** How each consonant is romanized at a syllable's start (ข kh, ต dt, อ nothing), as the notes write it. */
const SOUND = new Map(CONSONANTS.map((c) => [c.letter, c.initial]));
const PRE_VOWELS = 'เแโใไ';
const MARKS: Record<string, Exclude<ToneMark, 'none'>> = { '่': 'ek', '้': 'tho', '๊': 'tri', '๋': 'chattawa' };
/** Vowel signs written after the consonant (above, below or beside it), and ฤ, which spells a short ri. */
const VOWEL_SIGNS = 'ัิีึืุู็ะาำฤ';
const SHORT_SIGNS = 'ะัิึุ็ฤ';
/** Low consonants with no partner in the high class, which a ห (or a high or middle consonant before them) can lead. */
const SONORANTS = 'งญนมยรลว';
const CLUSTER_FIRST = 'กขคปผพตทสศจซ';
const CLUSTER_SECOND = 'รลว';
/** The longest syllable tried, in characters (เปรี้ยว is 7). */
const MAX_SYLLABLE = 9;
/** Splits looked at before giving up on a word, to keep a long phrase from taking long. */
const MAX_SPLITS = 64;

/** Whether `c` is one of the letters in `set` (a bare `includes` is true for an empty or missing letter). */
const oneOf = (set: string, c: string | undefined): boolean => !!c && [...c].length === 1 && set.includes(c);

interface Reading {
  tone: Tone;
  /** Character offsets in the syllable to color, with the class to color them. */
  colored: number[];
  cls: ToneClass;
  /** A consonant alone with its unwritten short a (the ส of สบาย), which can lead the next syllable. */
  lone: boolean;
  /** Whether the class came from the syllable before (ขนม's น), tried only when the letter's own class doesn't fit. */
  led: boolean;
}

/** The tone a syllable takes, from its class, its mark, and whether it's live and long (`toneOf`). */
const toneFor = (cls: ToneClass, mark: ToneMark, live: boolean, long: boolean): Tone =>
  toneOf({ text: '', roman: '', meaning: '', initial: '', cls, mark, live, long });

/**
 * Whether a romanized syllable starts with the sound of the consonant read as its start: kh for ข,
 * dt for ต, a vowel for อ. It keeps a split from matching the tones by accident (โร|งพ|ยา|บาล).
 */
function startsWithSound(roman: string, letter: string): boolean {
  const sound = SOUND.get(letter);
  if (sound === undefined) return false;
  const plain = roman.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  return sound ? plain.startsWith(sound) : !/^[bcdfghjklmnpqrstvwxyz]/.test(plain);
}

/**
 * The ways one written syllable can be read: each start it can have (a leading ห or อ, a cluster
 * or not, a class from the syllable before), with its tone, kept only when its first consonant makes
 * the sound `roman` starts with. Empty when it can't be one syllable.
 */
function readSyllable(s: string, before: ToneClass | undefined, roman: string): Reading[] {
  const ch = [...s];
  let i = 0;
  const pre = oneOf(PRE_VOWELS, ch[0]) ? ch[i++] : '';
  if (!CLASS.has(ch[i])) return [];
  const starts: { at: number; colored: number[]; cls: ToneClass; led: boolean }[] = [];
  const first = i;
  const own = CLASS.get(ch[first])!;
  const heard = ch[first] === 'ห' && oneOf(SONORANTS, ch[first + 1]) ? ch[first + 1] : ch[first];
  if (!startsWithSound(roman, heard)) return [];
  // A ห written straight before a low sonorant leads it (หมา, ไหน), as อ does ย (อย่า): neither is a syllable's start there.
  const leads = (ch[first] === 'ห' && oneOf(SONORANTS, ch[first + 1])) || (ch[first] === 'อ' && ch[first + 1] === 'ย');
  if (leads) starts.push({ at: first + 2, colored: [first, first + 1], cls: ch[first] === 'ห' ? 'high' : 'mid', led: false });
  else starts.push({ at: first + 1, colored: [first], cls: own, led: false });
  if (!leads && oneOf(CLUSTER_FIRST, ch[first]) && oneOf(CLUSTER_SECOND, ch[first + 1])) starts.push({ at: first + 2, colored: [first], cls: own, led: false });
  if (before && before !== 'low' && own === 'low' && oneOf(SONORANTS, ch[first])) starts.push({ at: first + 1, colored: [first], cls: before, led: true });

  const out: Reading[] = [];
  for (const start of starts) {
    const shape = syllableShape(pre, ch.slice(start.at));
    if (!shape) continue;
    out.push({ tone: toneFor(start.cls, shape.mark, shape.live, shape.long), colored: start.colored, cls: start.cls, lone: shape.lone, led: start.led });
  }
  return out;
}

/** What follows a syllable's first consonant, read for its tone mark, and whether it's live and long. Undefined when it isn't the rest of one syllable. */
function syllableShape(pre: string, rest: string[]): { mark: ToneMark; live: boolean; long: boolean; lone: boolean } | undefined {
  // A letter under ์ (and a vowel sign written with it, ดิ์) is silent.
  const kept: string[] = [];
  for (let k = 0; k < rest.length; k++) {
    if (rest[k + 1] === '์') { k++; continue; }
    if (rest[k + 2] === '์' && oneOf('ิุ', rest[k + 1])) { k += 2; continue; }
    kept.push(rest[k]);
  }
  let mark: ToneMark = 'none';
  const letters: string[] = [];
  for (const c of kept) {
    if (MARKS[c]) { if (mark !== 'none') return undefined; mark = MARKS[c]; continue; }
    if (!oneOf(VOWEL_SIGNS, c) && !CLASS.has(c)) return undefined;
    letters.push(c);
  }
  const consonants = letters.map((c, k) => (CLASS.has(c) ? k : -1)).filter((k) => k >= 0);
  const last = letters[letters.length - 1];
  // A last consonant is the final sound, except an อ that spells a vowel (ขอ, เธอ, ชื่อ).
  const finalAt = consonants.length && consonants[consonants.length - 1] === letters.length - 1 && last !== 'อ' ? letters.length - 1 : -1;
  if (finalAt >= 0 && !FINAL.get(last)) return undefined;
  // A consonant inside the vowel is one that spells part of it: ย after ี (เ-ีย), ว after ั or before the final (-ัว, -ว-), อ.
  const spellsVowel = (k: number) => (letters[k] === 'ย' && letters[k - 1] === 'ี')
    || (letters[k] === 'ว' && (letters[k - 1] === 'ั' || (k === 0 && finalAt === 1)))
    || letters[k] === 'อ';
  if (consonants.some((k) => k !== finalAt && !spellsVowel(k))) return undefined;
  if (consonants.filter((k) => k !== finalAt).length > 1) return undefined;
  const signs = letters.filter((c) => oneOf(VOWEL_SIGNS, c)).join('');
  const vowelLetter = consonants.some((k) => k !== finalAt);
  // ใ ไ ำ and เ-า are short but end in a y, m or w sound, so they're live.
  const endsSonorant = oneOf('ใไ', pre) || signs.includes('ำ') || (pre === 'เ' && signs === 'า' && finalAt < 0);
  const lone = !pre && !letters.length;
  let long: boolean;
  if (lone || (!pre && !signs && !vowelLetter)) long = false; // an unwritten short a or o: สบาย's ส, คน
  else if (endsSonorant || /[ะ็]/.test(signs)) long = false;
  else if (signs.includes('ั')) long = letters.includes('ว'); // -ัว is long ua; รัก is short
  else if (pre === 'เ' && signs === 'ิ') long = true; // เดิน
  else long = ![...signs].some((c) => oneOf(SHORT_SIGNS, c));
  const live = finalAt >= 0 ? ['ng', 'n', 'm', 'y', 'w'].includes(FINAL.get(last)!) : endsSonorant || long;
  return { mark, live, long, lone };
}

/** A romanization's syllables, or undefined when it holds anything but syllables, hyphens and spaces. */
function romanSyllables(roman: string): string[] | undefined {
  const text = roman.normalize('NFC').trim();
  if (!text || !/^[\p{L}\p{M}'’\s-]+$/u.test(text)) return undefined;
  return text.split(/[\s-]+/).filter(Boolean);
}

/** One way to cut a word into its syllables: the letters that start each, in their class, and where each ends. */
interface Split {
  colors: Map<number, ToneClass>;
  ends: number[];
}

/** Every way of cutting `entry` into syllables with the sounds and tones of `roman`'s. Undefined with none, or too many to look at. */
function splitsOf(entry: string, roman: string): { chars: string[]; tones: Tone[]; found: Split[] } | undefined {
  const romans = romanSyllables(roman);
  const tones = romans?.map(toneOfRoman);
  const word = entry.normalize('NFC');
  if (!romans || !tones || !/^[ก-๎\s]+$/u.test(word) || word.includes('ๆ') || word.includes('ฯ')) return undefined;
  // Spaces are breaks the split must keep; a syllable never spans one.
  const breaks = new Set<number>();
  const chars = [...word];
  chars.forEach((c, k) => { if (/\s/.test(c)) breaks.add(k); });

  const found: Split[] = [];
  const walk = (at: number, k: number, before: ToneClass | undefined, colors: Map<number, ToneClass>, ends: number[]): void => {
    if (found.length >= MAX_SPLITS) return;
    while (breaks.has(at)) { at++; before = undefined; }
    if (at >= chars.length || k >= tones.length) {
      if (at >= chars.length && k === tones.length) found.push({ colors, ends });
      return;
    }
    for (let end = at + 1; end <= Math.min(chars.length, at + MAX_SYLLABLE); end++) {
      if (breaks.has(end - 1)) break;
      const readings = readSyllable(chars.slice(at, end).join(''), before, romans[k]).filter((r) => r.tone === tones[k]);
      // A class from the syllable before is a reading of last resort: อเมริกา's ม is its own low class.
      const plain = readings.filter((r) => !r.led);
      for (const r of plain.length ? plain : readings) {
        const next = new Map(colors);
        r.colored.forEach((c) => next.set(at + c, r.cls));
        walk(end, k + 1, r.lone ? r.cls : undefined, next, [...ends, end]);
      }
    }
  };
  walk(0, 0, undefined, new Map(), []);
  return found.length && found.length < MAX_SPLITS ? { chars, tones, found } : undefined;
}

/**
 * A Thai word split into pieces, each consonant that starts a syllable with its class, or undefined
 * when the word can't be read with certainty from its letters and its romanization (see above).
 * The pieces join back into exactly `entry`.
 */
export function thaiClassSpans(entry: string, roman: string): ClassSpan[] | undefined {
  const splits = splitsOf(entry, roman);
  if (!splits) return undefined;
  const { chars, found } = splits;
  const key = (m: Map<number, ToneClass>) => [...m].sort((a, b) => a[0] - b[0]).map(([k, c]) => `${k}${c}`).join(',');
  if (found.some((s) => key(s.colors) !== key(found[0].colors))) return undefined;

  const { colors } = found[0];
  const spans: ClassSpan[] = [];
  chars.forEach((c, k) => {
    const cls = colors.get(k);
    const last = spans[spans.length - 1];
    if (last && last.cls === cls) last.text += c;
    else spans.push(cls ? { text: c, cls } : { text: c });
  });
  return spans;
}

/** A Thai word split into its syllables, each with its tone, or undefined when it isn't certain where one ends. */
export function thaiToneSpans(entry: string, roman: string): ToneSpan[] | undefined {
  const splits = splitsOf(entry, roman);
  if (!splits) return undefined;
  const { chars, tones, found: [{ ends }, ...others] } = splits;
  if (others.some((s) => s.ends.join() !== ends.join())) return undefined;
  return ends.map((end, k) => {
    const text = chars.slice(k ? ends[k - 1] : 0, end).join('');
    const tone = tones[k];
    return tone === 'mid' ? { text } : { text, tone };
  });
}

/**
 * The part of `spans` (which cover a whole word) from `start` to `end`, offsets in the word's text: for a word
 * drawn in pieces, a compound's tappable parts (CardSentence), each piece colored as the whole word is.
 */
export function classSpansBetween(spans: readonly ClassSpan[], start: number, end: number): ClassSpan[] {
  const out: ClassSpan[] = [];
  let at = 0;
  for (const s of spans) {
    const from = Math.max(start, at);
    const to = Math.min(end, at + s.text.length);
    if (from < to) out.push(s.cls ? { text: s.text.slice(from - at, to - at), cls: s.cls } : { text: s.text.slice(from - at, to - at) });
    at += s.text.length;
  }
  return out;
}
