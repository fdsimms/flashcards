import { isOmnilanguage, speechLangFor } from './cards';
import { studyDayStart } from './day';
import { inheritedSetting } from './deckTree';
import { formsOf, headword, withoutArticle, type PracticeRecord, isFormOfWord } from './forms';
import { atOnce } from './slices';
import type { Card, DeckSettings, Note, ReviewLogEntry } from './types';
import { keyFormValues } from './wordGrammar';

/**
 * Lookalike words: notes whose words look alike (esperar, espero, esperanza), so seeing one can
 * give away the answer to another. Two things use this:
 * - keeping them apart: once a word is seen (a card answered, or its forms practiced), the New
 *   and Review cards of its lookalikes wait a day or more, as Anki buries a note's siblings;
 * - showing a card sooner: when a lookalike got through anyway, the answer side offers to schedule
 *   the card as if it had been reviewed when the lookalike was seen (`soonerOffer`).
 * Only Omnilanguage notes, and only within one language.
 */

/** The shortest shared beginning that makes two words lookalikes. */
const MIN_SHARED = 4;
/** And the share of the shorter word it has to cover: esper(ar)/esper(o) 5 of 6, espera(r)/espera(nza) 6 of 8. */
const MIN_SHARE = 0.75;
/**
 * A shorter word than this links only to one at most `MAX_LONGER_BY` letters longer: an inflection
 * (Haus/Haustür) rather than a compound or derivation built on it (Haus/Hausaufgabe, nach/Nachricht).
 */
const MIN_STEM = 6;
const MAX_LONGER_BY = 3;

/**
 * Languages whose accents are compared away: they mark stress (Spanish, Greek, Portuguese), or are
 * routinely left off (French capitals). Everywhere else a marked letter is its own letter, so
 * Polish dziękuję and dzień, or German schon and schön, stay apart.
 */
const ACCENTS_IGNORED = new Set(['es', 'el', 'fr', 'pt']);

const unmarked = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');

/**
 * A word as it's compared: lower case, no article, nothing after a bracket or dash, and no accents
 * in a language whose accents don't change the letter (`lang` is a speech tag, `speechLangFor`).
 */
const STRESS_MARKED = new Set(['ru', 'uk']);
const withoutStress = (s: string) => s.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC');

export function lookalikeForm(word: string, lang: string | undefined): string {
  // Japanese writes its brackets and commas full width: 方（かた）, 今日、本日.
  const head = word.split(/\s[(—–-]|[(（]|[,、，]/)[0].trim();
  const lower = withoutArticle(head, lang).toLocaleLowerCase().normalize('NFC');
  const code = lang?.split('-')[0].toLowerCase() ?? '';
  // Stress marks added to a Russian or Ukrainian word for learning (молоко́) aren't spelling: they
  // come off, while й, ё and ї, which are letters, stay.
  const form = ACCENTS_IGNORED.has(code) ? unmarked(lower) : STRESS_MARKED.has(code) ? withoutStress(lower) : lower;
  return form.replace(/\s+/g, ' ').trim();
}

/** A note's language for grouping it with others: its speech tag, else its deck's top two levels. */
export function noteLanguage(note: Note): string {
  return speechLangFor(note) ?? note.deck.split('::').slice(0, 2).join('::');
}

/** A kanji (CJK ideograph, or 々). */
const KANJI = /[\u3400-\u4dbf\u4e00-\u9fff々]/;

/**
 * Japanese is compared by its characters, which carry far more than a letter: a word looks like
 * another when they share a beginning of `JA_MIN_SHARED` characters or more with a kanji in it,
 * covering most of the shorter one (経験 and 経験する, 約束 and 約束を破る, 日本 and 日本語), so a
 * suru verb, a phrase or a compound built on a word is linked to it. One shared kanji (新しい and
 * 新聞) isn't enough: 日 alone starts hundreds of words.
 */
const JA_MIN_SHARED = 2;
const isJapanese = (lang: string | undefined) => !!lang?.toLowerCase().startsWith('ja');

function sharedStart(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/**
 * Whether two compared words look alike: one starts most of the way into the other, and a short
 * word only links to its inflections, not to every longer word built on it.
 */
export function wordsLookAlike(a: string, b: string, lang?: string): boolean {
  if (!a || !b) return false;
  if (a === b) return true;
  if (isJapanese(lang)) {
    const [x, y] = [Array.from(a), Array.from(b)];
    let shared = 0;
    while (shared < x.length && shared < y.length && x[shared] === y[shared]) shared++;
    return shared >= JA_MIN_SHARED && shared >= MIN_SHARE * Math.min(x.length, y.length) && x.slice(0, shared).some((c) => KANJI.test(c));
  }
  const shorter = Math.min(a.length, b.length);
  const longer = Math.max(a.length, b.length);
  if (shorter < MIN_STEM && longer - shorter > MAX_LONGER_BY) return false;
  const shared = sharedStart(a, b);
  return shared >= MIN_SHARED && shared >= MIN_SHARE * shorter;
}

interface LookalikeWord { id: string; lang: string; word: string; forms: Set<string> }

/** Each note's word as last read. The index is built again whenever a note changes in a session; a note is replaced when it's edited, never changed in place, so only that one is read afresh. */
const wordsRead = new WeakMap<Note, LookalikeWord | undefined>();

function lookalikeWord(n: Note): LookalikeWord | undefined {
  if (!isOmnilanguage(n)) return undefined;
  const lang = noteLanguage(n);
  const word = lookalikeForm(headword(n), lang);
  if (!word) return undefined;
  const forms = new Set<string>();
  for (const f of formsOf(n).forms.filter(isFormOfWord)) for (const a of f.answers) forms.add(lookalikeForm(a, lang));
  for (const k of keyFormValues(n.fields.KeyForms)) forms.add(lookalikeForm(k, lang));
  return { id: n.id, lang, word, forms };
}

/**
 * Each note's lookalikes, by note id. Two notes are lookalikes when their words look alike, or
 * when one's word is among the other's listed forms (Forms, KeyForms; not Gender or the counting word).
 */
export const lookalikeIndex = (notes: readonly Note[]): Map<string, Set<string>> => atOnce(lookalikeIndexSteps(notes));

/** `lookalikeIndex` a note at a time (`inSlices`): the first time a collection is read, every word's forms are parsed. */
export function* lookalikeIndexSteps(notes: readonly Note[]): Generator<void, Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  const link = (a: string, b: string) => {
    if (a === b) return;
    (out.get(a) ?? out.set(a, new Set()).get(a)!).add(b);
    (out.get(b) ?? out.set(b, new Set()).get(b)!).add(a);
  };
  const byLang = new Map<string, LookalikeWord[]>();
  for (const n of notes) {
    if (!wordsRead.has(n)) { wordsRead.set(n, lookalikeWord(n)); yield; }
    const read = wordsRead.get(n);
    if (read) (byLang.get(read.lang) ?? byLang.set(read.lang, []).get(read.lang)!).push(read);
  }
  for (const [lang, words] of byLang) {
    yield;
    // Words sharing a beginning of MIN_SHARED letters (JA_MIN_SHARED characters) are the only ones that can look alike.
    const start = isJapanese(lang) ? JA_MIN_SHARED : MIN_SHARED;
    const buckets = new Map<string, typeof words>();
    const byWord = new Map<string, string[]>();
    for (const w of words) {
      const b = Array.from(w.word).slice(0, start).join('');
      (buckets.get(b) ?? buckets.set(b, []).get(b)!).push(w);
      (byWord.get(w.word) ?? byWord.set(w.word, []).get(w.word)!).push(w.id);
    }
    for (const bucket of buckets.values()) {
      for (let i = 0; i < bucket.length; i++) {
        for (let j = i + 1; j < bucket.length; j++) {
          if (wordsLookAlike(bucket[i].word, bucket[j].word, lang)) link(bucket[i].id, bucket[j].id);
        }
      }
    }
    for (const w of words) for (const f of w.forms) for (const id of byWord.get(f) ?? []) link(w.id, id);
  }
  return out;
}

/**
 * Two Japanese words of the same length that differ in one kanji and share another (劇団 and 劇場,
 * 毎日 and 毎年): easy to mix up when reading, so Similar words asks them. Not a lookalike: seeing
 * one doesn't give the other away, and a hold on these would keep back every word sharing a common
 * kanji with one just seen.
 */
export function kanjiNeighbors(a: string, b: string): boolean {
  const [x, y] = [Array.from(a), Array.from(b)];
  if (x.length !== y.length || x.length < 2) return false;
  const differ = x.map((c, i) => c !== y[i]);
  if (differ.filter(Boolean).length !== 1) return false;
  const at = differ.indexOf(true);
  return KANJI.test(x[at]) && KANJI.test(y[at]) && x.some((c, i) => i !== at && KANJI.test(c));
}

/** A word seen: one of its cards answered, or its forms practiced. */
export interface SeenEvent {
  noteId: string;
  at: Date;
  how: 'review' | 'practice';
}

/** Every word seen in `reviews` (answers) and `practice`, for holding lookalikes back and offering to show a card sooner. */
export function seenEvents(reviews: ReviewLogEntry[], noteOfCard: Map<string, string>, practice: PracticeRecord[]): SeenEvent[] {
  const out: SeenEvent[] = [];
  for (const r of reviews) {
    const noteId = noteOfCard.get(r.cardId);
    if (noteId) out.push({ noteId, at: new Date(r.reviewedAt), how: 'review' });
  }
  for (const p of practice) out.push({ noteId: p.noteId, at: new Date(p.practicedAt), how: 'practice' });
  return out;
}

/** How far back seen words are read: the longest a lookalike can be held, or offer to show a card sooner. */
export const SEEN_LOOKBACK_DAYS = 3;

/** Where reading seen words starts (`listReviews`, `listPractice`): the start of the earliest study day they can matter on. */
export function seenSince(now: Date, dayStartsAtHour: number): Date {
  return windowStart(now, dayStartsAtHour, SEEN_LOOKBACK_DAYS);
}

/** The lookalike settings for a deck: its own, else its nearest ancestor's, else the defaults. */
export interface LookalikeSettings {
  keepApart: boolean;
  /** Study days a lookalike waits: 1 is until tomorrow. */
  days: number;
  offerSooner: boolean;
}

export const LOOKALIKE_DAY_CHOICES = [1, 2, 3] as const;

export function lookalikeSettings(deck: string, all: Map<string, DeckSettings>): LookalikeSettings {
  return {
    keepApart: inheritedSetting(deck, all, 'keepLookalikesApart') ?? true,
    days: inheritedSetting(deck, all, 'lookalikeDays') ?? 1,
    offerSooner: inheritedSetting(deck, all, 'offerSooner') ?? true,
  };
}

/** The start of the study day `days - 1` days before the one `now` is in. */
function windowStart(now: Date, dayStartsAtHour: number, days: number): Date {
  const start = studyDayStart(now, dayStartsAtHour);
  start.setDate(start.getDate() - (days - 1));
  return start;
}

/** The latest time a lookalike of `noteId` was seen at or after `since`. */
function latestLookalike(noteId: string, index: ReadonlyMap<string, ReadonlySet<string>>, events: SeenEvent[], since: Date): SeenEvent | undefined {
  const related = index.get(noteId);
  if (!related) return undefined;
  let best: SeenEvent | undefined;
  for (const e of events) {
    if (e.at < since || !related.has(e.noteId)) continue;
    if (!best || e.at > best.at) best = e;
  }
  return best;
}

/**
 * Cards held back because a lookalike was seen within their deck's window. Only New and Review
 * cards wait, as Anki buries only those: a card in learning keeps its steps. Nothing is written:
 * a held card is simply left out of the queue, and comes back once the window has passed.
 */
export function heldCards(input: {
  cards: Card[];
  deckOf: Map<string, string>;
  index: ReadonlyMap<string, ReadonlySet<string>>;
  events: SeenEvent[];
  settings: Map<string, DeckSettings>;
  now: Date;
  dayStartsAtHour: number;
}): Set<string> {
  const held = new Set<string>();
  if (!input.events.length) return held;
  // Each word's latest sighting, read once: the only one the hold can turn on. Scanning the events
  // for each card is cards x events, and Review's events hold every forms practice answer ever given.
  const lastSeen = new Map<string, number>();
  for (const e of input.events) {
    const at = e.at.getTime();
    if (at > (lastSeen.get(e.noteId) ?? -Infinity)) lastSeen.set(e.noteId, at);
  }
  const perDeck = new Map<string, LookalikeSettings>();
  const since = new Map<number, number>();
  for (const c of input.cards) {
    if (c.sched.state !== 0 && c.sched.state !== 2) continue;
    const related = input.index.get(c.noteId);
    if (!related) continue;
    const deck = input.deckOf.get(c.noteId) ?? '';
    const s = perDeck.get(deck) ?? perDeck.set(deck, lookalikeSettings(deck, input.settings)).get(deck)!;
    if (!s.keepApart) continue;
    let seen = -Infinity;
    for (const id of related) seen = Math.max(seen, lastSeen.get(id) ?? -Infinity);
    const from = since.get(s.days) ?? since.set(s.days, windowStart(input.now, input.dayStartsAtHour, s.days).getTime()).get(s.days)!;
    if (seen < from) continue;
    // A card answered since its lookalike was seen has already had its turn.
    if (!(c.sched.lastReview && new Date(c.sched.lastReview).getTime() >= seen)) held.add(c.id);
  }
  return held;
}

/** How far back a lookalike makes the answer side offer to show a card sooner: today and two days before. */
export const SOONER_DAYS = SEEN_LOOKBACK_DAYS;

/**
 * The lookalike that may have given away a Review card's answer: one seen since the card was last
 * reviewed, within `SOONER_DAYS`. Scheduling the answer from that moment instead of the last
 * review gives the smaller interval FSRS gives a card reviewed then (`countFrom` in scheduler.ts).
 *
 * With the card's deck keeping lookalikes apart (`heldDays`, its `lookalikeDays`), only one seen
 * within that window counts: one seen before it is what the hold already judged far enough apart,
 * and cutting the interval for it would penalize every card the hold kept apart, the day after.
 */
export function soonerOffer(input: {
  card: Card;
  index: ReadonlyMap<string, ReadonlySet<string>>;
  events: SeenEvent[];
  now: Date;
  dayStartsAtHour: number;
  heldDays?: number;
}): SeenEvent | undefined {
  const { card } = input;
  if (card.sched.state !== 2 || !card.sched.lastReview) return undefined;
  const last = new Date(card.sched.lastReview);
  const since = windowStart(input.now, input.dayStartsAtHour, Math.min(input.heldDays ?? SOONER_DAYS, SOONER_DAYS));
  const seen = latestLookalike(card.noteId, input.index, input.events, since > last ? since : last);
  return seen && seen.at > last && seen.at <= input.now ? seen : undefined;
}

/** "earlier today", "yesterday", "2 days ago", by study days. */
export function whenSeen(at: Date, now: Date, dayStartsAtHour: number): string {
  const days = Math.round((studyDayStart(now, dayStartsAtHour).getTime() - studyDayStart(at, dayStartsAtHour).getTime()) / 86400000);
  return days <= 0 ? 'earlier today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
