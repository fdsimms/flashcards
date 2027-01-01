import { headword } from '../../core/forms';
import { htmlToText } from '../../core/html';
import { fitsSentences } from '../../core/progress';
import { SKILL_TAG } from '../../core/skillTag';
import { meaningSet } from '../../core/synonyms';
import type { Card, Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { asName } from '../../reader/picture/things';
import { moreWords } from '../skillWords';
import { isPlace, PLACE_IDS, PLACES, RELATIONS, sits, THING_IDS, THINGS, type PlaceId, type Relation, type SeenId, type ThingId } from './cast';
import { canSay, relationsAt, SCENE_LANGUAGES, type SceneLanguage, type SceneWord } from './sentences';

/**
 * Which of the learner's words a Picture card can use: the ones with a drawing, found by their meaning, the same in every
 * language. One known well enough for a sentence (`fitsSentences`) can be asked about in the picture; one whose meaning →
 * word card is being reviewed too is asked for, since saying a word is harder than knowing it. Only reads. Pure, tested.
 */

export interface KnownWord extends SceneWord { /** It can be asked for, not only shown. */ say: boolean }
export interface PictureWords {
  things: Partial<Record<ThingId, KnownWord>>;
  places: Partial<Record<PlaceId, KnownWord>>;
  /** The words for on, under and in, each by whether it can be asked for. */
  relations: Partial<Record<Relation, boolean>>;
  is?: boolean;
}

type PictureCard = Pick<Card, 'noteId' | 'kind' | 'suspended' | 'retired'> & { sched: Pick<Card['sched'], 'state' | 'scheduledDays'> };

const BY_NAME: ReadonlyMap<string, SeenId> = new Map([
  ...THING_IDS.flatMap((id) => [THINGS[id].english, ...(THINGS[id].also ?? [])].map((name) => [name, id] as const)),
  ...PLACE_IDS.map((id) => [PLACES[id].english, id] as const),
  ['fridge', 'fridge'],
]);

/** What's drawn for a note, and how far down its meanings that is: "young woman; girl" is a girl only after it's a young woman. */
function seenIn(note: Note): { id: SeenId; at: number } | undefined {
  const pos = htmlToText(note.fields.PartOfSpeech ?? '').toLowerCase();
  if (pos && !pos.includes('noun')) return undefined;
  const names = [...meaningSet(note.fields.Meaning ?? '')].map(asName);
  const at = names.findIndex((name) => BY_NAME.has(name));
  return at < 0 ? undefined : { id: BY_NAME.get(names[at]!)!, at };
}

/** The words of `language` a picture can use. Undefined for a language with no Picture cards. */
export function pictureWords(language: Language, notes: Iterable<Note>, cards: Iterable<PictureCard>, isLanguages: (note: Note) => boolean): PictureWords | undefined {
  const rules = SCENE_LANGUAGES[language];
  if (!rules) return undefined;
  const level = new Map<string, boolean>();
  for (const c of cards) {
    if (c.suspended || c.retired) continue;
    const say = c.kind === 'reverse' && c.sched.state === 2;
    if (say || fitsSentences(c)) level.set(c.noteId, say || !!level.get(c.noteId));
  }
  const out: PictureWords = { things: {}, places: {}, relations: {} };
  const best = new Map<SeenId, number>();
  for (const n of notes) {
    const say = level.get(n.id);
    if (say === undefined || n.tags.includes(SKILL_TAG) || !isLanguages(n)) continue;
    const entry = headword(n);
    const relation = RELATIONS.find((r) => rules.relations[r].includes(entry));
    if (relation) { out.relations[relation] = say || !!out.relations[relation]; continue; }
    if (rules.is.includes(entry)) { out.is = say || !!out.is; continue; }
    const seen = seenIn(n);
    if (!seen || !canSay(rules, seen.id) || (isPlace(seen.id) && !relationsAt(rules, seen.id).length)) continue;
    const word = rules.word(n, isPlace(seen.id));
    // Two notes for one drawing: the one that means it first, then the one that can be asked for.
    const rank = seen.at * 2 + (say ? 0 : 1);
    if (!word || rank >= (best.get(seen.id) ?? Infinity)) continue;
    best.set(seen.id, rank);
    if (isPlace(seen.id)) out.places[seen.id] = { ...word, say };
    else out.things[seen.id] = { ...word, say };
  }
  return out;
}

/** How many a card waits for before it starts, and how many a started one keeps going with: words come and go around `fitsSentences`, and the card would with them. */
const NEEDS = { things: 8, places: 2 } as const;
export const KEEPS = { things: 7, places: 1 } as const;

const ids = <K extends string>(of: Partial<Record<K, unknown>>) => Object.keys(of) as K[];
/** Where something of theirs can be, said with words they know. */
export const sayable = (words: PictureWords, rules: SceneLanguage): { of: PlaceId; relation: Relation }[] =>
  ids(words.places).flatMap((of) => relationsAt(rules, of).filter((relation) => words.relations[relation] !== undefined).map((relation) => ({ of, relation })))
    .filter(({ of, relation }) => ids(words.things).some((id) => sits(id, relation, of)));

/** What a Picture card still waits for, said for a person; nothing once it can be dealt. `running`: it has started. */
export function pictureMissing(language: Language, words: PictureWords | undefined, running: boolean): string[] {
  const rules = SCENE_LANGUAGES[language];
  if (!rules || !words) return [];
  const needs = running ? KEEPS : NEEDS;
  // A bird only ever sits in a tree, so it's not one the rest of the questions can use.
  const things = ids(words.things).filter((id) => !THINGS[id].perches).length, places = ids(words.places).length;
  const out: string[] = [];
  if (things < needs.things) out.push(moreWords(NEEDS.things - things, 'words for animals and things'));
  if (places < needs.places) out.push(moreWords(NEEDS.places - places, 'words for furniture and places'));
  if (!sayable(words, rules).length) {
    const at = new Set((places ? ids(words.places) : PLACE_IDS).flatMap((of) => relationsAt(rules, of)));
    const ways = RELATIONS.filter((r) => at.has(r)).map((r) => rules.relations[r][0]!);
    if (ways.length) out.push(ways.length > 1 ? `${ways.slice(0, -1).join(', ')} or ${ways[ways.length - 1]}` : ways[0]!);
  }
  if (words.is === undefined) out.push(rules.is[0]!);
  return out;
}
