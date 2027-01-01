import type { Language } from '../../reader/api';
import { alike, aThing, englishOf, fits, inEnglish, isMany, isPlace, isSeen, isThing, PLACES, RELATIONS, sits, sizeOf, THINGS, type PlaceId, type Relation, type SeenId, type Stage, type ThingId } from './cast';
import { relationsAt, SCENE_LANGUAGES, sayName, sayWhere, wordInEnglish, type Said, type SceneWord } from './sentences';
import { sayable, type PictureWords } from './words';

/**
 * A Picture card's round: one picture made of the learner's words, and five questions about it. First what some things are
 * called, then which one a word is, for a word they only recognize, then a whole sentence for where something is, and last
 * a sentence to make true by putting something in the picture. So each word is asked for before the card shows it, and the
 * sentences come once their words have been met. Each question holds its picture and every word in it, so it's shown the
 * same again after an undo, or by itself when only it was missed. Pure, tested; the drawing is draw.ts.
 */

/** Five (the owner's choice, 1 January 2027, over three): enough to name things, find one and say where they are. */
export const PICTURE_QUESTIONS = 5;

export type PictureAsk = 'name' | 'find' | 'where' | 'build';

/** Something in the picture: on the ground with its middle at `x`, or on, under or in a place. */
export interface Standing { id: SeenId; x?: number; relation?: Relation; of?: PlaceId }

export interface PictureQuestion {
  ask: PictureAsk;
  /** What it's about: what to name or find, whose place to say, or what to put in. */
  about: SeenId;
  /** Where that is, or goes, for the two that ask about it. */
  relation?: Relation;
  of?: PlaceId;
  stage: Stage;
  /** Everything in the picture as it's asked, each place before what's at it. */
  standing: Standing[];
  /** The words for all of it, and for what's in `tray`. */
  words: Partial<Record<SeenId, SceneWord>>;
  /** What there is to put in the picture. */
  tray?: ThingId[];
  /** What a later question asks the word of, so nothing says it before then. */
  later?: SeenId[];
}

export const WIDTH = 340;
export const HEIGHT = 250;
/** How close to the edge anything stands, and how much two things side by side may overlap. */
const EDGE = 6;
const OVERLAP = 3;
/** How many pictures are tried keeping to what wasn't asked lately, then to what wasn't asked last time, then with anything. */
const TRIES = [80, 120, 400] as const;

const shuffled = <T>(of: readonly T[], random: () => number): T[] => of.map((v) => [random(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

/** Side by side across the picture, in any order, or undefined when they don't fit. */
function across(ids: readonly SeenId[], random: () => number): Map<SeenId, number> | undefined {
  const order = shuffled(ids, random), widths = order.map((id) => sizeOf(id).width);
  const gap = (WIDTH - 2 * EDGE - widths.reduce((n, w) => n + w, 0)) / (order.length + 1);
  if (gap < -OVERLAP) return undefined;
  let x = EDGE + gap;
  return new Map(order.map((id, i) => { const at = Math.round(x + widths[i]! / 2); x += widths[i]! + gap; return [id, at]; }));
}

/** A question's key: what it asks of what, and where that is. */
export const pictureKey = (q: PictureQuestion): string => ['picture', q.ask, q.about, ...(q.relation && q.of ? [q.relation, q.of] : [])].join(':');

/** The round, or undefined when the words don't make a picture. `recent` are the keys of the questions asked lately, least recent first: what they were about waits while there's something else. */
export function dealPicture(language: Language, words: PictureWords | undefined, recent: readonly string[] = [], random: () => number = Math.random): PictureQuestion[] | undefined {
  if (!words || !SCENE_LANGUAGES[language]) return undefined;
  const askedIn = (keys: readonly string[]) => new Map(keys.flatMap((key, i) => key.split(':').slice(2).map((id) => [id, i] as const)));
  const lately = [askedIn(recent), askedIn(recent.slice(-PICTURE_QUESTIONS)), new Map<string, number>()];
  for (const [n, tries] of TRIES.entries()) for (let i = 0; i < tries; i++) {
    const round = deal(language, words, lately[n]!, random);
    if (round) return round;
  }
  return undefined;
}

function deal(language: Language, words: PictureWords, asked: ReadonlyMap<string, number>, random: () => number): PictureQuestion[] | undefined {
  const rules = SCENE_LANGUAGES[language]!;
  // Those not asked lately first, in any order, then those asked longest ago.
  const lately = <T extends SeenId>(of: readonly T[]) => shuffled(of, random).sort((a, b) => (asked.get(a) ?? -1) - (asked.get(b) ?? -1));
  const word = (id: SeenId) => (isPlace(id) ? words.places[id] : words.things[id])!;
  const all = lately(Object.keys(words.things).filter((id): id is ThingId => isSeen(id) && isThing(id)));

  // Where: one or two places that can be in one picture, the first of them one that something can be said of.
  const ways = sayable(words, rules);
  const places = lately(Object.keys(words.places).filter((id): id is PlaceId => isSeen(id) && isPlace(id)));
  const first = places.find((id) => ways.some((w) => w.of === id));
  if (!first) return undefined;
  const stage = shuffled(PLACES[first].stages, random)[0]!;
  const second = places.find((id) => id !== first && PLACES[id].stages.includes(stage) && sizeOf(id).width + sizeOf(first).width < 262);
  const here = second && random() < .9 ? [first, second] : [first];

  const used: ThingId[] = [];
  const take = (from: readonly ThingId[], ok: (id: ThingId) => boolean): ThingId | undefined => {
    const id = from.find((x) => !used.includes(x) && !used.some((u) => alike(u, x)) && ok(x));
    if (id) used.push(id);
    return id;
  };
  const spots = shuffled(here.flatMap((of) => relationsAt(rules, of).map((relation) => ({ of, relation }))), random);
  const known = spots.filter((s) => words.relations[s.relation] !== undefined);

  // A whole sentence to say, where every word of it can be asked for, and there's another left to make. Mostly: the words for one may not leave enough for the rest.
  const standing: Standing[] = [];
  const told = words.is && known.length > 1 && random() < .9 ? known.find((s) => words.relations[s.relation] && word(s.of).say && all.some((id) => word(id).say && sits(id, s.relation, s.of))) : undefined;
  const teller = told && take(all, (id) => word(id).say && sits(id, told.relation, told.of));
  if (told && teller) standing.push({ id: teller, ...told });
  // Sentences to make true, one beside a sentence said, else two.
  const builds = known.filter((s) => s !== told).slice(0, teller ? 1 : 2).flatMap((s) => { const id = take(all, (x) => sits(x, s.relation, s.of)); return id ? [{ id, ...s }] : []; });
  if (!builds.length) return undefined;

  // The rest are things to name or find: one place, unless its word is the one a sentence asks for, and what stands about.
  const rest = PICTURE_QUESTIONS - builds.length - (teller ? 1 : 0);
  const place = here.find((id) => id !== told?.of);
  const count = rest - (place ? 1 : 0);
  // Words that can be asked for, and one that's only recognized, so those come up too.
  const says = all.filter((id) => word(id).say), sees = all.filter((id) => !word(id).say);
  const turns = Array.from({ length: count }, (_, i) => (i === 1 ? [...sees, ...says] : [...says, ...sees]));
  // Nothing more goes at a place to be named, or a ring around the bed would have a sheep in it too.
  const open = spots.filter((s) => s !== told && !builds.some((b) => b.of === s.of && b.relation === s.relation) && !(s.of === place && word(place).say));
  const subjects: SeenId[] = place ? [place] : [], free: ThingId[] = [], room = here.length > 1 ? 2 : 3;
  for (const from of turns) {
    // One at a place nothing else is asked of, when there's one to spare; else on the floor.
    const spare = free.length && open.length > (count - subjects.length > 1 ? 0 : 1) ? open[open.length - 1] : undefined;
    const at = spare && take(from, (id) => sits(id, spare.relation, spare.of));
    if (spare && at) { open.pop(); standing.push({ id: at, ...spare }); subjects.push(at); continue; }
    const id = free.length < room ? take(from, (x) => !THINGS[x].perches && sizeOf(x).width < 74) : undefined;
    if (!id) return undefined;
    free.push(id);
    subjects.push(id);
  }
  const at = across([...here, ...free], random);
  if (!at) return undefined;
  const scene: Standing[] = [...[...here, ...free].map((id) => ({ id, x: at.get(id)! })), ...standing];

  const asks = shuffled(subjects, random).map((about) => ({ ask: word(about).say ? 'name' as const : 'find' as const, about }));
  const asking: Pick<PictureQuestion, 'ask' | 'about' | 'relation' | 'of' | 'tray'>[] = [
    ...asks.filter((a) => a.ask === 'name'),
    ...asks.filter((a) => a.ask === 'find'),
    ...(told && teller ? [{ ask: 'where' as const, about: teller, ...told }] : []),
    ...builds.map(({ id, relation, of }) => {
      const spares = shuffled(all.filter((x) => !used.includes(x) && !THINGS[x].perches && !alike(x, id)).slice(0, 6), random).slice(0, 2);
      return { ask: 'build' as const, about: id, relation, of, tray: shuffled([id, ...spares], random) };
    }),
  ];
  if (asking.some((a) => a.ask === 'build' && a.tray!.length < 3)) return undefined;
  return asking.map((a, i): PictureQuestion => {
    const put = asking.slice(0, i).filter((b) => b.ask === 'build').map((b): Standing => ({ id: b.about, relation: b.relation, of: b.of }));
    const there = [...scene, ...put];
    const later = asking.slice(i + 1).filter((b) => b.ask !== 'build').flatMap((b) => (b.ask === 'where' ? [b.about, b.of!] : [b.about]));
    const kept = Object.fromEntries([...there.map((s) => s.id), ...(a.tray ?? [])].map((id) => { const { say: _say, ...w } = word(id); return [id, w]; }));
    return { ...a, stage, standing: there, words: kept, ...(later.length ? { later } : {}) };
  });
}

/** The answer: a word, or a sentence. */
export function pictureSaid(language: Language, q: PictureQuestion): Said | undefined {
  const rules = SCENE_LANGUAGES[language], word = q.words[q.about];
  if (!rules || !word) return undefined;
  if (q.ask === 'name' || q.ask === 'find') return sayName(rules, q.about, word);
  const place = q.of && q.words[q.of];
  return place && q.relation && isThing(q.about) ? sayWhere(rules, q.about, word, q.relation, q.of!, place) : undefined;
}

/** What a question says on the card, in English. */
export function pictureText(q: PictureQuestion): string {
  const many = isMany(q.about);
  if (q.ask === 'name') return many ? 'What are these?' : "What's this?";
  if (q.ask === 'where') return `${many ? 'Where are' : "Where's"} the ${englishOf(q.about)}?`;
  return q.ask === 'find' ? 'Tap it in the picture' : 'Make the picture match';
}

/** Whether the answer is said or typed, and marked by the learner. The others are tapped or put in, so the card can tell. */
export const isSaid = (q: PictureQuestion): boolean => q.ask === 'name' || q.ask === 'where';

/** What VoiceOver says for the picture: the one thing it's asking about, or everything in it. In English, as someone looking at it sees it. */
export function pictureLabel(q: PictureQuestion): string {
  const fact = (s: Standing) => (s.of && s.relation && isThing(s.id) ? inEnglish(s.id, s.relation, s.of) : `There ${isMany(s.id) ? 'are' : 'is'} ${aThing(s.id)}.`);
  const about = q.standing.find((s) => s.id === q.about);
  return `Picture. ${isSaid(q) && about ? (q.ask === 'name' ? `The ring is around ${aThing(q.about)}.` : fact(about)) : q.standing.map(fact).join(' ')}`;
}

/** What a miss says under the question: a line of its own, and what was tapped or made, in the language and in English. */
export interface Told { lead: string; text?: string; roman?: string; english?: string }

/** What tapping the wrong thing says: what it is, with its word unless a later question asks for that. */
export function wrongTap(language: Language, q: PictureQuestion, tapped: SeenId): Told {
  const rules = SCENE_LANGUAGES[language], word = q.words[tapped];
  const lead = isMany(tapped) ? 'Those are' : "That's";
  if (q.later?.includes(tapped) || !word) return { lead, english: aThing(tapped) };
  return { lead, text: word.text, ...(word.roman ? { roman: word.roman } : {}), english: rules ? wordInEnglish(rules, tapped) : aThing(tapped) };
}

/** What putting `piece` at a place does: right, or what's wrong with it. */
export function putIn(language: Language, q: PictureQuestion, piece: ThingId, at: { relation: Relation; of: PlaceId }): 'right' | Told {
  if (piece === q.about && at.relation === q.relation && at.of === q.of) return 'right';
  const rules = SCENE_LANGUAGES[language], word = q.words[piece], place = q.words[at.of];
  if (!fits(piece, at.relation, at.of)) return { lead: "It doesn't fit there." };
  if (!rules || !word || !place) return { lead: "That doesn't match." };
  const made = rules.where(word, at.relation, place);
  return { lead: 'That would be', text: made.text, ...(made.roman ? { roman: made.roman } : {}), english: inEnglish(piece, at.relation, at.of) };
}

/** The picture once the question is answered: with the piece where it goes. */
export const answered = (q: PictureQuestion): Standing[] => (q.ask === 'build' ? [...q.standing, { id: q.about, relation: q.relation, of: q.of }] : q.standing);

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const isRelation = (v: unknown): v is Relation => RELATIONS.includes(v as Relation);
const isAt = (v: Record<string, unknown>) => isSeen(v.of) && isPlace(v.of) && isRelation(v.relation) && !!PLACES[v.of].holds[v.relation];

/** Whether a stored question is one this version can draw: everything in it has its drawing, its place and its word. */
export function isPictureQuestion(v: Record<string, unknown>): boolean {
  const { ask, about, standing, words, tray, stage } = v;
  if (!['name', 'find', 'where', 'build'].includes(ask as string) || !isSeen(about) || (stage !== 'room' && stage !== 'outside')) return false;
  if (!Array.isArray(standing) || !isObject(words) || (v.later !== undefined && !Array.isArray(v.later))) return false;
  const worded = (id: unknown) => isSeen(id) && isObject(words[id]) && typeof (words[id] as Record<string, unknown>).text === 'string';
  const on = new Set(standing.filter((s) => isObject(s) && typeof s.x === 'number').map((s) => (s as { id: unknown }).id));
  if (!standing.every((s) => isObject(s) && worded(s.id) && (typeof s.x === 'number' || (isAt(s) && on.has(s.of) && isThing(s.id as SeenId))))) return false;
  if ((ask === 'where' || ask === 'build') && !(isAt(v) && on.has(v.of) && isThing(about))) return false;
  if (ask === 'build') return Array.isArray(tray) && tray.includes(about) && tray.every((id) => worded(id) && isThing(id as SeenId));
  return standing.some((s) => (s as { id: unknown }).id === about);
}
