// Which things a picture to describe (reader/picture/picture.ts) can have because their words are in the deck, and what someone
// met at the bar can do and like (reader/picture/strangers.ts): a card for one is known by its meaning, the same in every language. Pure, so it's tested; it only reads.
import { headword } from '../core/forms';
import { fitsSentences } from '../core/progress';
import { SKILL_TAG } from '../core/skillTag';
import { meaningSet } from '../core/synonyms';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import type { DeckWords } from '../reader/picture/menu';
import { asName, namesOf, THING_IDS, type ThingId } from '../reader/picture/things';
import { languageOfDeck } from './skills';

const BY_NAME: ReadonlyMap<string, ThingId> = new Map(THING_IDS.flatMap((id) => namesOf(id).map((name) => [name, id] as const)));

type SomeCards = Iterable<{ noteId: string; sched: Pick<Card['sched'], 'state' | 'scheduledDays'>; suspended?: boolean; retired?: boolean }>;

/** What the words in `language` mean, each without its article: the ones known well enough to say in a sentence (`fitsSentences`), and the ones being studied or still to come that aren't yet. */
export function deckWords(language: Language, notes: Iterable<Note>, cards: SomeCards): DeckWords {
  const fits = new Map<string, boolean>();
  for (const c of cards) if (!c.suspended && !c.retired) fits.set(c.noteId, fits.get(c.noteId) || fitsSentences(c));
  const known = new Set<string>(), learning = new Set<string>();
  for (const n of notes) {
    const isKnown = fits.get(n.id);
    if (isKnown === undefined || n.tags.includes(SKILL_TAG) || languageOfDeck(n.deck)?.language !== language) continue;
    // An English deck's word is the name itself, and its meaning may be in another language.
    const said = language === 'en' ? headword(n) : n.fields.Meaning ?? '';
    for (const m of meaningSet(said)) (isKnown ? known : learning).add(asName(m));
  }
  // Another card's word for the same thing is enough to know it.
  return { known, learning: new Set([...learning].filter((m) => !known.has(m))) };
}

/** The things whose word in `language` is known. */
export function knownThings(language: Language, notes: Iterable<Note>, cards: SomeCards): Set<ThingId> {
  return new Set([...deckWords(language, notes, cards).known].flatMap((m) => BY_NAME.get(m) ?? []));
}
