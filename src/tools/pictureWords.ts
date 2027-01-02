// Which things a picture to describe (reader/picture/picture.ts) can have because their words are in the deck, and what someone
// met at the bar can do and like (reader/picture/strangers.ts): a card for one is known by its meaning, the same in every language. Pure, so it's tested; it only reads.
import { headword } from '../core/forms';
import { fitsSentences } from '../core/progress';
import { SKILL_TAG } from '../core/skillTag';
import { meaningSet } from '../core/synonyms';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import type { DeckWords } from '../reader/picture/menu';
import { asName, COLORS, namesOf, WORD_IDS, type KnownWord } from '../reader/picture/things';
import { languageOfDeck } from './skills';

/** A name can be more than one of them: "orange" is the fruit and the color. */
const BY_NAME = new Map<string, KnownWord[]>();
for (const [name, id] of [...WORD_IDS.flatMap((id) => namesOf(id).map((n) => [n, id] as const)), ...COLORS.map((c) => [c, c] as const), ['grey', 'gray'] as const]) BY_NAME.set(name, [...(BY_NAME.get(name) ?? []), id]);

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

/** The things, clothes and colors whose word in `language` is known. */
export function knownThings(language: Language, notes: Iterable<Note>, cards: SomeCards): Set<KnownWord> {
  return new Set([...deckWords(language, notes, cards).known].flatMap((m) => BY_NAME.get(m) ?? []));
}

/** With this many words in the pictures still new in a language, or fewer, it's time more things were drawn (the owner asked for a check, 2 January 2027). */
export const FEW_LEFT = 8;
/** What there is to say of a language whose pictures have nearly run out of new words, each picture having one or two (picture.ts, `MOST_NEW`). Null while there are plenty. */
export function lowOnNew(language: string, known: ReadonlySet<KnownWord>): string | null {
  const left = WORD_IDS.filter((id) => !known.has(id)).length;
  if (left > FEW_LEFT) return null;
  return left ? `Only ${left} ${left === 1 ? 'word' : 'words'} in these pictures ${left === 1 ? 'is' : 'are'} still new to you in ${language}. It's time to have more things drawn.`
    : `You know every word in these pictures in ${language}. It's time to have more things drawn.`;
}
