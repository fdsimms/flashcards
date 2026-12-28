import { studyDayKey } from '../core/day';
import { isInDeck } from '../core/deckTree';
import { headword } from '../core/forms';
import { htmlToText } from '../core/html';
import { isSettled } from '../core/progress';
import { SKILL_TAG, SPELL_CARD_TAG, SPELLING_SUBDECK, isSkillsDeck } from '../core/skillTag';
import { meaningOf } from '../core/cram';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { drillBack, drillFront, esc, GROUP_TITLES, skillLanguageDeck } from './skills';

/**
 * Spelling cards: a skill card per Thai word the learner knows well, to type whole on the Thai keyboard from its meaning,
 * sound and audio, with its own FSRS memory apart from the word's cards. The first showing copies the word with it on
 * screen, to find the keys; later ones ask from memory, with Next letter to get unstuck. `SPELL_CARDS_A_DAY` new ones a
 * day, shortest words first, added while the deck's skill cards are on and automatic. It isn't a drill step: like a verb
 * card it has no weekly cap. Nothing here rates: the learner's tap does.
 */

/** New spelling cards a deck gets a day (the owner's choice, 28 December 2026, over 5: typing Thai is slow). */
export const SPELL_CARDS_A_DAY = 3;

/** The languages with spelling cards. */
export const SPELL_LANGUAGES: readonly Language[] = ['th'];

/** The word a skill note's tags make it a spelling card for, with its language; undefined for any other note. */
export function spellingCardOf(tags: readonly string[]): { wordNoteId: string; language: Language } | undefined {
  if (!tags.includes(SKILL_TAG)) return undefined;
  const wordNoteId = tags.find((t) => t.startsWith(SPELL_CARD_TAG))?.slice(SPELL_CARD_TAG.length);
  const language = tags.find((t) => t.startsWith(`${SKILL_TAG}::lang::`))?.slice(`${SKILL_TAG}::lang::`.length) as Language | undefined;
  return wordNoteId && language && SPELL_LANGUAGES.includes(language) ? { wordNoteId, language } : undefined;
}

export interface SpellingWord {
  entry: string;
  meaning: string;
  roman: string;
}

/** Thai letters, vowels and tone marks only: one word as it's typed, with no spaces, digits or punctuation. */
const TYPEABLE = /^[\u0e01-\u0e3a\u0e40-\u0e4e]+$/;

/** A note's word as a spelling card asks it, or undefined when it can't be asked (a phrase, no meaning). */
export function spellingWord(note: Note | undefined): SpellingWord | undefined {
  if (!note) return undefined;
  const entry = headword(note).normalize('NFC');
  const meaning = meaningOf(note);
  if (!TYPEABLE.test(entry) || !meaning) return undefined;
  return { entry, meaning, roman: htmlToText(note.fields.Transliteration ?? '').trim() };
}

/** The next letter to type: the first one of `entry` that `typed` doesn't have in its place. Undefined once it's all there. */
export function nextLetter(entry: string, typed: string): string | undefined {
  const want = Array.from(entry);
  const got = Array.from(typed.normalize('NFC').trim());
  const at = want.findIndex((ch, i) => got[i] !== ch);
  return at < 0 ? undefined : want[at];
}

/** A vowel or tone mark is shown on a dotted circle, so it isn't drawn on nothing. */
export const shownLetter = (letter: string): string => (/^\p{M}/u.test(letter) ? `◌${letter}` : letter);

export interface SpellingDraft {
  /** `<language deck>::Spelling`, made if the collection lacks it. */
  deck: string;
  language: Language;
  fields: { Front: string; Back: string };
  tags: string[];
}

function draftOf(deck: string, language: Language, languageName: string, noteId: string, word: SpellingWord): SpellingDraft {
  const title = word.roman ? `${word.meaning} (${word.roman})` : word.meaning;
  return {
    deck,
    language,
    fields: { Front: drillFront(languageName, GROUP_TITLES.spelling, title, 'Write this word, then check it.'), Back: drillBack(`<div>${esc(word.entry)}</div>`) },
    tags: [SKILL_TAG, `${SPELL_CARD_TAG}${noteId}`, `${SKILL_TAG}::lang::${language}`],
  };
}

export interface SpellingInput {
  notes: ReadonlyMap<string, Note>;
  cards: readonly Card[];
  settingsOf: (deck: string) => { on: boolean; auto: boolean; off: readonly string[] };
  languageOf: (deck: string) => { language: Language; name: string } | undefined;
  now: Date;
  dayStartsAtHour: number;
}

/**
 * The spelling cards to add now: for each language deck with a `Skills` subdeck, in a language that has them, with skill cards
 * on, automatic and Spelling on, enough to make `SPELL_CARDS_A_DAY` counting the ones added today and the ones not yet
 * answered. Words with a settled card and no spelling card, shortest first, then oldest. A generator, so it runs in slices
 * beside a review (`inSlices`).
 */
export function* spellingCardSteps(input: SpellingInput): Generator<void, SpellingDraft[]> {
  const { notes, cards, now, dayStartsAtHour: H } = input;
  const cardsOf = new Map<string, Card[]>();
  for (const c of cards) if (!c.retired) cardsOf.set(c.noteId, [...(cardsOf.get(c.noteId) ?? []), c]);
  const languageDecks = new Set<string>();
  const have = new Set<string>();
  const fronts = new Set<string>();
  const existing: Note[] = [];
  for (const n of notes.values()) {
    if (!n.tags.includes(SKILL_TAG)) continue;
    if (isSkillsDeck(n.deck)) languageDecks.add(skillLanguageDeck(n.deck));
    const spell = spellingCardOf(n.tags);
    if (!spell) continue;
    have.add(spell.wordNoteId);
    fronts.add(n.fields.Front ?? '');
    existing.push(n);
  }
  const today = studyDayKey(now, H);
  const out: SpellingDraft[] = [];
  for (const deck of languageDecks) {
    const found = input.languageOf(deck);
    const settings = input.settingsOf(deck);
    if (!found || !SPELL_LANGUAGES.includes(found.language) || !settings.on || !settings.auto || settings.off.includes('spelling')) continue;
    const used = existing.filter((n) => isInDeck(n.deck, deck) && (studyDayKey(new Date(Number(n.id)), H) === today || (cardsOf.get(n.id) ?? []).some((c) => c.sched.state === 0))).length;
    let room = SPELL_CARDS_A_DAY - used;
    if (room <= 0) continue;
    const words: { n: Note; word: SpellingWord }[] = [];
    for (const n of notes.values()) {
      yield;
      if (have.has(n.id) || n.tags.includes(SKILL_TAG) || !isInDeck(n.deck, deck) || !(cardsOf.get(n.id) ?? []).some((c) => !c.suspended && isSettled(c))) continue;
      const word = spellingWord(n);
      if (word) words.push({ n, word });
    }
    words.sort((a, b) => Array.from(a.word.entry).length - Array.from(b.word.entry).length || Number(a.n.id) - Number(b.n.id));
    const entries = new Set<string>();
    for (const { n, word } of words) {
      if (room <= 0) break;
      const draft = draftOf(`${deck}::${SPELLING_SUBDECK}`, found.language, found.name, n.id, word);
      // The same word twice, or two words that would make the same front, get one card.
      if (entries.has(word.entry) || fronts.has(draft.fields.Front)) continue;
      entries.add(word.entry);
      fronts.add(draft.fields.Front);
      out.push(draft);
      room--;
    }
  }
  return out;
}
