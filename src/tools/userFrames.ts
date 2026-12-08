import type { Language, WritingRequest } from '../reader/api';
import { LANGUAGE_ORDER } from '../reader/languages';
import { ENGLISH_FORMS, type EnglishForm } from './englishVerbs';
import { GRAMMAR_POINTS } from '../core/grammar';
import { builtinFrames, CATEGORY_LABELS, FRAME_CATEGORIES, FRAME_THEMES, GAP, FORM_LABELS, patternForms, replaceFrames, type Frame, type FrameCategory, type FramePattern, type FrameThemeId, type SentenceKind } from './frames';

/**
 * Frames the owner adds, kept in the Anki collection (src/anki/userFrames.ts) so the phone and the MCP see the same.
 * The app's own frames (frames.ts) stay as they are; these are added to them when the collection is read
 * (`applyUserFrames`), as new frames, or as a pattern for a built-in frame in a language it lacks or in place of one it
 * has. Whatever does not pass `userFrameProblems` is left out when it is read, never repaired, so a hand-edited or
 * out-of-date value cannot break the drill. server/mcp/franki_mcp/frames.py checks the same rules before it writes.
 */

/** A frame of the owner's own: what the shared list has for the app's frames, and how each language says it. */
export interface UserFrame {
  /** `u-` and lowercase words joined by hyphens. Written into the card (`frames-<language>-<id>`), so it never changes. */
  id: string;
  theme: FrameThemeId;
  /** The English the learner says it from, with `{}` where the slot word's meaning goes ("I want to see {}."). */
  english: string;
  slot: FrameCategory[];
  kind: SentenceKind;
  verb?: boolean;
  inflect?: EnglishForm;
  patterns: Partial<Record<Language, FramePattern>>;
}

export interface UserFrames {
  frames: UserFrame[];
  /** Patterns for the app's own frames, by frame id: a language that lacks one, or a replacement of one it has. */
  patterns: Record<string, Partial<Record<Language, FramePattern>>>;
}

export const NO_USER_FRAMES: UserFrames = { frames: [], patterns: {} };

/** Languages written in other than Latin letters, whose patterns need a `roman` line (a romanization, or kana). */
export const ROMAN_LANGUAGES: readonly Language[] = ['th', 'ja', 'ru', 'el'];

export const USER_FRAME_ID = /^u-[a-z0-9]+(-[a-z0-9]+)*$/;
export const MAX_ID = 40;
export const MAX_ENGLISH = 100;
export const MAX_PATTERN = 120;
/** The longest `lesson` a pattern can carry, in characters. */
export const MAX_LESSON = 600;

/** What the owner types where the word goes, in the English and in a pattern. */
export const SLOT_MARK = '___';

const EM_DASH = '—';
const count = (s: string, mark: string): number => s.split(mark).length - 1;
const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** What is typed in the editor, for what is stored: the English's `___` is `{}`, a pattern's is `_`. */
export const fromTyped = (typed: string, stored: '{}' | '_'): string => typed.replace(SLOT_MARK, stored);
/** What is stored, for the editor to show. */
export const toTyped = (stored: string): string => stored.replace(/\{\}|_/, SLOT_MARK);

/**
 * An id for a new frame from its English ("I want to see {}." is `u-i-want-to-see`), one `taken` ids don't have:
 * a number is added when the words are used already. Never changes once the frame has cards, which is why it isn't asked for.
 */
export function makeUserFrameId(english: string, taken: ReadonlySet<string>): string {
  const words = english.replace(/\{\}|___/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean);
  let base = `u-${words.join('-') || 'frame'}`.slice(0, MAX_ID - 3).replace(/-+$/, '');
  if (!USER_FRAME_ID.test(base)) base = 'u-frame';
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** Why a pattern in `language` can't be used, in plain sentences; none when it can. */
export function patternProblems(language: string, p: unknown): string[] {
  if (!(LANGUAGE_ORDER as string[]).includes(language)) return [`"${language}" is not a language Franki has.`];
  if (!isObject(p)) return ['The pattern is missing.'];
  const out: string[] = [];
  const text = p.text;
  if (typeof text !== 'string' || !text.trim()) out.push('The pattern needs text.');
  else {
    if (count(text, GAP) !== 1) out.push(`The pattern needs ${SLOT_MARK} once, where the word goes.`);
    if (text.length > MAX_PATTERN) out.push(`The pattern is longer than ${MAX_PATTERN} characters.`);
    if (text.includes(EM_DASH)) out.push('The pattern has an em dash. Use a period, comma or parentheses.');
  }
  const roman = p.roman;
  if (roman === undefined || roman === '') {
    if ((ROMAN_LANGUAGES as string[]).includes(language)) out.push(language === 'ja' ? 'The reading in kana is missing.' : 'The romanization is missing.');
  } else if (typeof roman !== 'string' || count(roman, GAP) !== 1) out.push(`The ${language === 'ja' ? 'reading' : 'romanization'} needs ${SLOT_MARK} once, in the same place.`);
  else if (roman.length > MAX_PATTERN || roman.includes(EM_DASH)) out.push(`The ${language === 'ja' ? 'reading' : 'romanization'} is too long or has an em dash.`);
  if (p.english !== undefined && !englishOk(p.english)) out.push(`The English for this language needs {} once and no more than ${MAX_ENGLISH} characters.`);
  if (p.slot !== undefined && slotProblems(p.slot)) out.push(slotProblems(p.slot)!);
  if (p.kind !== undefined && p.kind !== 'question' && p.kind !== 'statement') out.push('Kind is a question or a statement.');
  if (p.verb !== undefined && typeof p.verb !== 'boolean') out.push('verb is yes or no.');
  if (p.inflect !== undefined && !(ENGLISH_FORMS as readonly unknown[]).includes(p.inflect)) out.push(inflectProblem);
  const forms = patternForms(language as Language);
  if (p.form !== undefined && !(forms as readonly unknown[]).includes(p.form)) out.push(forms.length ? `form is one of: ${forms.join(', ')}.` : `form is only for a language whose verb notes have forms: ${Object.keys(FORM_LABELS).join(', ')}.`);
  if (p.lesson !== undefined && (typeof p.lesson !== 'string' || !p.lesson.trim() || p.lesson.length > MAX_LESSON || p.lesson.includes(EM_DASH))) out.push(`The lesson is plain sentences, up to ${MAX_LESSON} characters, with no em dash.`);
  if (p.point !== undefined && GRAMMAR_POINTS.find((g) => g.id === p.point)?.language !== language) out.push(`point is one of this language's grammar points: ${GRAMMAR_POINTS.filter((g) => g.language === language).map((g) => g.id).join(', ') || 'it has none'}.`);
  if (p.later !== undefined && (typeof p.later !== 'boolean' || p.point === undefined)) out.push('later is yes or no, and only with a point.');
  return out;
}

const inflectProblem = `inflect is one of: ${ENGLISH_FORMS.join(', ')}.`;

function englishOk(v: unknown): boolean {
  return typeof v === 'string' && !!v.trim() && v.length <= MAX_ENGLISH && count(v, '{}') === 1 && !v.includes(EM_DASH);
}

function slotProblems(v: unknown): string | undefined {
  if (!Array.isArray(v) || !v.length || v.length > 4) return 'Choose one to four kinds of word for the slot.';
  if (!v.every((c) => (FRAME_CATEGORIES as readonly unknown[]).includes(c)) || new Set(v).size !== v.length) return 'The slot takes each kind of word once, from the list.';
  return undefined;
}

/** Why a frame can't be used, given the ids already taken (the app's and the other added ones); none when it can. */
export function userFrameProblems(f: unknown, taken: ReadonlySet<string>): string[] {
  if (!isObject(f)) return ['The frame is missing.'];
  const out: string[] = [];
  if (typeof f.id !== 'string' || !USER_FRAME_ID.test(f.id) || f.id.length > MAX_ID) out.push(`The id is "u-" and lowercase words joined by hyphens, up to ${MAX_ID} characters.`);
  else if (taken.has(f.id)) out.push(`The id ${f.id} is already used.`);
  if (!FRAME_THEMES.some((t) => t.id === f.theme)) out.push(`The theme is one of: ${FRAME_THEMES.map((t) => t.id).join(', ')}.`);
  if (!englishOk(f.english)) out.push(`The English needs ${SLOT_MARK} once, where the word goes, and no more than ${MAX_ENGLISH} characters.`);
  const slot = slotProblems(f.slot);
  if (slot) out.push(slot);
  if (f.kind !== 'question' && f.kind !== 'statement') out.push('Kind is a question or a statement.');
  if (f.verb !== undefined && typeof f.verb !== 'boolean') out.push('verb is yes or no.');
  if (f.inflect !== undefined && !(ENGLISH_FORMS as readonly unknown[]).includes(f.inflect)) out.push(inflectProblem);
  if (f.participle !== undefined && typeof f.participle !== 'boolean') out.push('participle is yes or no.');
  if (!isObject(f.patterns) || !Object.keys(f.patterns).length) out.push('Add the pattern for at least one language.');
  else for (const [language, p] of Object.entries(f.patterns)) out.push(...patternProblems(language, p).map((m) => `${language}: ${m}`));
  return out;
}

/** A pattern as it is stored: only the fields that are set, so an old value never drags in a stale one. */
function cleanPattern(p: Record<string, unknown>): FramePattern {
  return {
    text: p.text as string,
    ...(typeof p.roman === 'string' && p.roman ? { roman: p.roman } : {}),
    ...(typeof p.english === 'string' ? { english: p.english } : {}),
    ...(Array.isArray(p.slot) ? { slot: p.slot as FrameCategory[] } : {}),
    ...(p.kind === 'question' || p.kind === 'statement' ? { kind: p.kind } : {}),
    ...(typeof p.verb === 'boolean' ? { verb: p.verb } : {}),
    ...(typeof p.inflect === 'string' ? { inflect: p.inflect as EnglishForm } : p.participle === true ? { inflect: 'participle' as const } : {}),
    ...(typeof p.form === 'string' ? { form: p.form } : {}),
    ...(typeof p.lesson === 'string' && p.lesson.trim() ? { lesson: p.lesson.trim() } : {}),
    ...(typeof p.point === 'string' ? { point: p.point } : {}),
    ...(p.later === true ? { later: true } : {}),
  };
}

/**
 * The frames in a stored value, with whatever fails `userFrameProblems` or `patternProblems` left out, and a line
 * for each thing left out so a screen or the MCP can say so. A value that isn't an object has none.
 */
export function parseUserFrames(raw: unknown, builtinIds: ReadonlySet<string> = new Set(builtinFrames().frames.map((f) => f.id))): { frames: UserFrames; problems: string[] } {
  const out: UserFrames = { frames: [], patterns: {} };
  const problems: string[] = [];
  if (!isObject(raw)) return { frames: out, problems };
  const taken = new Set(builtinIds);
  for (const f of Array.isArray(raw.frames) ? raw.frames : []) {
    const found = userFrameProblems(f, taken);
    const id = isObject(f) && typeof f.id === 'string' ? f.id : '?';
    if (found.length) { problems.push(`${id}: ${found.join(' ')}`); continue; }
    const g = f as Record<string, unknown>;
    taken.add(g.id as string);
    out.frames.push({
      id: g.id as string, theme: g.theme as FrameThemeId, english: g.english as string, slot: [...(g.slot as FrameCategory[])], kind: g.kind as SentenceKind,
      ...(g.verb === true ? { verb: true } : {}), ...(g.inflect ? { inflect: g.inflect as EnglishForm } : g.participle === true ? { inflect: 'participle' as const } : {}),
      patterns: Object.fromEntries(Object.entries(g.patterns as Record<string, Record<string, unknown>>).map(([l, p]) => [l, cleanPattern(p)])),
    });
  }
  if (isObject(raw.patterns)) {
    for (const [id, byLanguage] of Object.entries(raw.patterns)) {
      if (!builtinIds.has(id)) { problems.push(`${id}: not one of the app's frames.`); continue; }
      if (!isObject(byLanguage)) continue;
      for (const [language, p] of Object.entries(byLanguage)) {
        const found = patternProblems(language, p);
        if (found.length) { problems.push(`${id} in ${language}: ${found.join(' ')}`); continue; }
        (out.patterns[id] ??= {})[language as Language] = cleanPattern(p as Record<string, unknown>);
      }
    }
  }
  return { frames: out, problems };
}

/** The app's frames with the owner's added, as the lists `replaceFrames` takes. */
export function mergeUserFrames(user: UserFrames): { frames: Frame[]; patterns: Partial<Record<Language, Record<string, FramePattern>>> } {
  const merged = builtinFrames();
  for (const f of user.frames) {
    merged.frames.push({ id: f.id, theme: f.theme, english: f.english, slot: f.slot, kind: f.kind, user: true, ...(f.verb ? { verb: true } : {}), ...(f.inflect ? { inflect: f.inflect } : {}) });
    for (const [language, p] of Object.entries(f.patterns)) (merged.patterns[language as Language] ??= {})[f.id] = p!;
  }
  for (const [id, byLanguage] of Object.entries(user.patterns)) {
    for (const [language, p] of Object.entries(byLanguage)) (merged.patterns[language as Language] ??= {})[id] = p!;
  }
  return merged;
}

/** Puts the owner's frames in use, or with none the app's own again. Every module reading `FRAMES` sees it. */
export function applyUserFrames(user: UserFrames = NO_USER_FRAMES): void {
  const merged = mergeUserFrames(user);
  replaceFrames(merged.frames, merged.patterns);
}

/**
 * What Claude is asked to judge about a pattern being written (New frame, Check with Claude): the pattern and the English as typed,
 * with ___ where the word goes, and the kinds of word that fill it. None until both have their gap, so nothing is sent that
 * `patternProblems` would refuse.
 */
export function frameCheckRequest(language: Language, english: string, pattern: string, slot: readonly FrameCategory[]): Extract<WritingRequest, { kind: 'frame' }> | undefined {
  if (count(pattern, SLOT_MARK) !== 1 || count(english, SLOT_MARK) !== 1) return undefined;
  const kinds = slot.length ? slot.map((c) => CATEGORY_LABELS[c]).join(', ') : 'any word';
  return { kind: 'frame', language, attempt: pattern.trim(), english: english.trim(), meaning: kinds };
}
