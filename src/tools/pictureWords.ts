// Which things a picture to describe (reader/picture/picture.ts) can have because their words are in the deck, and what someone
// met at the bar can do and like (reader/picture/strangers.ts): a card for one is known by its meaning, the same in every language. Pure, so it's tested; it only reads.
import { headword } from '../core/forms';
import { fitsSentences } from '../core/progress';
import { SKILL_TAG } from '../core/skillTag';
import { meaningSet } from '../core/synonyms';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { asName, namesOf, THING_IDS, type ThingId } from '../reader/picture/things';
import { languageOfDeck } from './skills';

const BY_NAME: ReadonlyMap<string, ThingId> = new Map(THING_IDS.flatMap((id) => namesOf(id).map((name) => [name, id] as const)));

type SomeCards = Iterable<{ noteId: string; sched: Pick<Card['sched'], 'state' | 'scheduledDays'>; suspended?: boolean; retired?: boolean }>;

/** What the words in `language` known well enough to say in a sentence (`fitsSentences`) mean, each without its article. */
export function knownMeanings(language: Language, notes: Iterable<Note>, cards: SomeCards): Set<string> {
  const known = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired && fitsSentences(c)) known.add(c.noteId);
  const out = new Set<string>();
  for (const n of notes) {
    if (!known.has(n.id) || n.tags.includes(SKILL_TAG) || languageOfDeck(n.deck)?.language !== language) continue;
    // An English deck's word is the name itself, and its meaning may be in another language.
    const said = language === 'en' ? headword(n) : n.fields.Meaning ?? '';
    for (const m of meaningSet(said)) out.add(asName(m));
  }
  return out;
}

/** The things whose word in `language` is known. */
export function knownThings(language: Language, notes: Iterable<Note>, cards: SomeCards): Set<ThingId> {
  return new Set([...knownMeanings(language, notes, cards)].flatMap((m) => BY_NAME.get(m) ?? []));
}
