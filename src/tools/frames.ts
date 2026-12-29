import type { Language } from '../reader/api';
import { ASPECT_LANGUAGES, type Aspect } from '../core/aspectTags';
import { beforeWord, wordAsSaid } from './elision';
import { leadingArticle, type Gender } from '../core/gender';
import type { Speaker } from '../core/speaker';
import { inFormOf, pluralOf, type EnglishForm } from './englishVerbs';
import { addsLast, afterPreposition, nounPhrase, type EnglishNoun, type NounNumber } from './englishNouns';
import { isAnimal, objectElsewhere, oddNoun, oddQuality, oddVerb, OWN_OBJECT } from './oddPairs';
import { FRENCH_FRAMES } from './french/frames';
import { GERMAN_FRAMES } from './german/frames';
import { germanOrder } from './german/wordOrder';
import { norwegianOrder } from './norwegian/wordOrder';
import { polishOrder } from './polish/wordOrder';
import { NORWEGIAN_FRAMES } from './norwegian/frames';
import { POLISH_FRAMES } from './polish/frames';
import { SPANISH_FRAMES } from './spanish/frames';
import { GREEK_FRAMES } from './greek/frames';
import { distinct, type Phrase } from './phrase';
import { pickOther } from './random';
import { reflexiveFor } from './reflexive';
import type { Particle } from '../reader/lessons';
import { JAPANESE_FRAMES } from './japanese/frames';
import { RUSSIAN_FRAMES } from './russian/frames';
import { THAI_ENDINGS, THAI_FRAMES } from './thai/frames';

/**
 * Frames: sentences a learner has to be able to say in every language ("I want to go to the park"),
 * drilled as a pattern with a slot that takes a different word each time. The frame is the same
 * whatever the language; only how it is said differs, so the list below is shared and each language
 * says its own way in `FRAME_PATTERNS`. A card is one frame in one language, scheduled for the
 * pattern, and each round fills the slot with words the learner has studied, found by a `cat::` tag
 * on the note (`cat::place`, or `cat::none` for a word no frame takes). The tag is added when the note is
 * made: Read & Listen's drafting suggests one (server/reader note_queue.py `CATEGORIES`, tagged in
 * src/reader/noteQueue.ts), and the MCP's lint asks an agent for one (omnilanguage.py `category-missing`).
 * Nothing here rates, schedules or writes a card.
 *
 * To add a frame: one entry in `FRAMES`, then a line for it in each language's file that says it
 * (src/tools/thai/frames.ts). A language without a line for a frame simply doesn't offer it, and
 * tests/tools/frames.test.ts fails on a pattern for an unknown frame, a missing gap or a missing romanization.
 *
 * A grammar point whose definition names several constructions (server/reader grammar_points.json: Norwegian
 * Future is skal and kommer til å, Greek θα is will and would) needs a frame for each one worth learning. A point
 * practiced by only one of them teaches the learner that the other doesn't exist: the lesson says both, the
 * cards drill one. tests/tools/lessonWords.test.ts fails on a new one (`.claude/rules/grammar-lessons.md`).
 */

/** What kind of word a slot takes. A note joins one with the tag `cat::<id>` (`categoryTag`). */
export const FRAME_CATEGORIES = ['place', 'thing', 'food', 'activity', 'action', 'person', 'quality', 'time', 'task', 'feeling'] as const;
export type FrameCategory = (typeof FRAME_CATEGORIES)[number];

/** How a category reads in a sentence ("3 more place words"). */
export const CATEGORY_LABELS: Record<FrameCategory, string> = { place: 'place', thing: 'thing', food: 'food and drink', activity: 'activity', action: 'action', person: 'person', quality: 'quality', time: 'time', task: 'task', feeling: 'feeling' };

export const CATEGORY_TAG_PREFIX = 'cat::';
export const categoryTag = (category: FrameCategory): string => `${CATEGORY_TAG_PREFIX}${category}`;

/** The tag a note carries when no frame takes its word, so a word that was looked at can be told from one that was missed. */
export const NO_CATEGORY = 'none';

/** The `cat::` tag for a category as Claude's draft or an agent gave it ("place", "none"), or undefined for anything else. */
export const categoryTagOf = (value: string | undefined): string | undefined =>
  value === NO_CATEGORY || (FRAME_CATEGORIES as readonly string[]).includes(value ?? '') ? `${CATEGORY_TAG_PREFIX}${value}` : undefined;

/** Which categories a note's tags put it in. */
export const categoriesOf = (tags: readonly string[]): FrameCategory[] => {
  // Anki ignores a tag's case, so `Cat::Place` is the same tag as `cat::place`.
  const lower = new Set(tags.map((t) => t.toLowerCase()));
  return FRAME_CATEGORIES.filter((c) => lower.has(categoryTag(c)));
};

/** A question or a statement: the polite ending a language adds differs between them (Thai women's คะ and ค่ะ). */
export type SentenceKind = 'question' | 'statement';

/** The themes the frames are grouped in on the Sentence frames screen: each is a switch in Skill cards (`frames-<theme>`). */
export const FRAME_THEMES = [
  { id: 'order', title: 'Ordering and shopping' },
  { id: 'go', title: 'Getting around' },
  { id: 'help', title: 'Asking for help' },
  { id: 'people', title: 'People and feelings' },
  { id: 'describe', title: 'Describing' },
  { id: 'time', title: 'Time' },
  { id: 'grammar', title: 'Grammar words' },
] as const;
export type FrameThemeId = (typeof FRAME_THEMES)[number]['id'];

export interface Frame {
  /** Stable: it is written into the card (`frames-<language>-<id>`). */
  id: string;
  theme: FrameThemeId;
  /** Added by the owner (userFrames.ts) and not part of the app: it can be edited and removed. */
  user?: boolean;
  /** The English the learner is asked to say it from. `{}` is where the slot word's meaning goes. */
  english: string;
  /** The categories of word that fit the slot. */
  slot: readonly FrameCategory[];
  kind: SentenceKind;
  /** The slot takes a bare verb ("Could you open it?"): its "to" and a preposition left hanging are left off the English. */
  verb?: boolean;
  /** How the English puts the slot's word: a past participle ("Have you eaten yet?"), a simple past ("He ate."), an -ing form, a comparative or superlative ("It's bigger."), or a noun's plural ("Two coffees, please."). From `inFormOf`, or the note's own `eng::` phrase put in the same form. */
  inflect?: EnglishForm;
}

const BUILTIN_FRAMES: readonly Frame[] = [
  { id: 'go-to', theme: 'go', english: 'I want to go to the {}.', slot: ['place'], kind: 'statement' },
  { id: 'where-is', theme: 'go', english: 'Where is the {}?', slot: ['place', 'thing'], kind: 'question' },
  { id: 'do-you-have', theme: 'order', english: 'Do you have any {}?', slot: ['thing', 'food'], kind: 'question' },
  { id: 'can-i-have', theme: 'order', english: 'Can I have the {}?', slot: ['food', 'thing'], kind: 'question' },
  { id: 'how-much', theme: 'order', english: 'How much is the {}?', slot: ['thing', 'food'], kind: 'question' },
  { id: 'looking-for', theme: 'order', english: "I'm looking for the {}.", slot: ['thing', 'place'], kind: 'statement' },
  { id: 'need', theme: 'order', english: 'I need the {}.', slot: ['thing'], kind: 'statement' },
  { id: 'like', theme: 'people', english: 'I like {}.', slot: ['food', 'thing', 'activity'], kind: 'statement' },
  // Said with the word as the subject, so where "favorite" and the article agree with it, each gender has its own sentence (`genders`).
  { id: 'favorite', theme: 'people', english: '{} is my favorite.', slot: ['food', 'thing', 'place'], kind: 'statement' },
  { id: 'get-to', theme: 'go', english: 'How do I get to the {}?', slot: ['place'], kind: 'question' },
  { id: 'help', theme: 'help', english: 'Can you help me with the {}?', slot: ['thing'], kind: 'question' },
  // Ordering and asking about things.
  { id: 'without', theme: 'order', english: 'No {}, please.', slot: ['food', 'thing'], kind: 'statement' },
  { id: 'allergic', theme: 'order', english: "I'm allergic to {}.", slot: ['food', 'thing'], kind: 'statement' },
  { id: 'what-kinds', theme: 'order', english: 'What kinds of {} do you have?', slot: ['food', 'thing'], kind: 'question' },
  { id: 'what-kind', theme: 'order', english: 'What kind of {} is it?', slot: ['food', 'thing'], kind: 'question' },
  { id: 'dont-have', theme: 'order', english: "We don't have any {}.", slot: ['thing', 'food'], kind: 'statement' },
  { id: 'dont-forget', theme: 'help', english: "Don't forget the {}.", slot: ['thing'], kind: 'statement' },
  // Getting around, and asking for something to be done.
  { id: 'opens', theme: 'go', english: 'What time does the {} open?', slot: ['place'], kind: 'question' },
  { id: 'closes', theme: 'go', english: 'What time does the {} close?', slot: ['place'], kind: 'question' },
  { id: 'how-long', theme: 'go', english: 'How long does it take to get to the {}?', slot: ['place'], kind: 'question' },
  { id: 'been-to', theme: 'go', english: 'Have you ever been to {}?', slot: ['place'], kind: 'question' },
  { id: 'could-you', theme: 'help', english: 'Could you {}?', slot: ['action'], kind: 'question', verb: true },
  // Describing: the slot takes a quality (an adjective, a color).
  { id: 'is-it', theme: 'describe', english: 'Is it {}?', slot: ['quality'], kind: 'question' },
  { id: 'not-anymore', theme: 'describe', english: "It's not {} anymore.", slot: ['quality'], kind: 'statement' },
  // People.
  { id: 'visit', theme: 'people', english: "I'm going to see {}.", slot: ['person'], kind: 'statement' },
  { id: 'worried', theme: 'people', english: "I'm worried about {}.", slot: ['person'], kind: 'statement' },
  { id: 'miss', theme: 'people', english: 'I miss {}.', slot: ['person'], kind: 'statement' },
  { id: 'work-at', theme: 'people', english: 'I work at a {}.', slot: ['place'], kind: 'statement' },
  // Time, finishing things, and asking what something is called.
  { id: 'last', theme: 'time', english: 'Last {}.', slot: ['time'], kind: 'statement' },
  { id: 'done-yet', theme: 'help', english: 'Have you {} yet?', slot: ['task', 'action'], kind: 'question', verb: true, inflect: 'participle' },
  { id: 'call-in-thai', theme: 'help', english: 'What do you call the {} in Thai?', slot: ['thing', 'food', 'place'], kind: 'question' },
  // Grammar words: the small words (just, almost, don't, can, need to) that are hard to learn alone, drilled around a verb from the deck.
  // The English puts the slot's word in the form its sentence needs (inflect): a bare verb, a past participle, an -ing form, or -er and -est.
  { id: 'just', theme: 'grammar', english: "I've just {}.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'almost', theme: 'grammar', english: "I've almost {}.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'dont', theme: 'grammar', english: "Don't {}.", slot: ['action'], kind: 'statement', verb: true },
  { id: 'going-to', theme: 'grammar', english: "I'm going to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'planning', theme: 'grammar', english: "I'm planning to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'can', theme: 'grammar', english: 'I can {}.', slot: ['action'], kind: 'statement', verb: true },
  { id: 'need-to', theme: 'grammar', english: 'I need to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'might', theme: 'grammar', english: 'I might {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'risk', theme: 'grammar', english: 'I risk {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'also', theme: 'grammar', english: 'I {} too.', slot: ['action'], kind: 'statement', verb: true },
  { id: 'myself', theme: 'grammar', english: "I'll {} it myself.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'right-now', theme: 'grammar', english: "I'm {} right now.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'still', theme: 'grammar', english: "I'm still {}.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'more', theme: 'grammar', english: "It's {}.", slot: ['quality'], kind: 'statement', inflect: 'comparative' },
  { id: 'most', theme: 'grammar', english: "It's the {}.", slot: ['quality'], kind: 'statement', inflect: 'superlative' },
  { id: 'before', theme: 'grammar', english: "I've {} before.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'want-to', theme: 'grammar', english: 'I want to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'should', theme: 'grammar', english: 'You should {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'please-do', theme: 'help', english: 'Please {}.', slot: ['action'], kind: 'statement', verb: true },
  { id: 'add-too', theme: 'grammar', english: "I'd like {} too.", slot: ['thing', 'food'], kind: 'statement' },
  { id: 'i-have-no', theme: 'grammar', english: "I don't have any {}.", slot: ['thing', 'food'], kind: 'statement' },
  { id: 'there-is-no', theme: 'grammar', english: "There's no {}.", slot: ['thing', 'food'], kind: 'statement' },
  // Said only in a grammar point's card (grammarCards.ts): the plain, negative and past sentences of a point, which no language has as a frame of its own.
  { id: 'will-do', theme: 'grammar', english: "I'll {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  // One action or ongoing, a choice some languages make after "will" and "want to" (Greek's θα γράψω and θα γράφω): each half with the words that decide it.
  { id: 'will-tomorrow', theme: 'grammar', english: "I'll {} tomorrow.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'will-be-all-day', theme: 'grammar', english: "I'll be {} all day.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'want-to-today', theme: 'grammar', english: 'I want to {} today.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'want-to-every-day', theme: 'grammar', english: 'I want to {} every day.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'wont', theme: 'grammar', english: "I won't {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'did-not', theme: 'grammar', english: "I didn't {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'have-done', theme: 'grammar', english: "I've already {}.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'didnt-yesterday', theme: 'grammar', english: "I didn't {} yesterday.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'not-want-to', theme: 'grammar', english: "I don't want to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'wanted-to', theme: 'grammar', english: 'I wanted to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'was-doing', theme: 'grammar', english: 'I was {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'not-right-now', theme: 'grammar', english: "I'm not {} right now.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'lets', theme: 'grammar', english: "Let's {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'shall-we', theme: 'grammar', english: 'Shall we {}?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'finished-doing', theme: 'grammar', english: "I've finished {}.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'used-to', theme: 'grammar', english: 'I used to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'would', theme: 'grammar', english: 'I would {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'want-you-to', theme: 'grammar', english: 'I want you to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'he-has', theme: 'grammar', english: 'He has already {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'ever', theme: 'grammar', english: 'Have you ever {}?', slot: ['action', 'task'], kind: 'question', verb: true, inflect: 'participle' },
  { id: 'or-not', theme: 'grammar', english: 'Is it {} or not?', slot: ['quality'], kind: 'question' },
  { id: 'he-used-to', theme: 'grammar', english: 'He used to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'he-will', theme: 'grammar', english: "He'll {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'he-would-do', theme: 'grammar', english: 'He would {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'he-did', theme: 'grammar', english: 'He {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'past' },
  { id: 'want-him-to', theme: 'grammar', english: 'I want him to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'i-did', theme: 'grammar', english: 'I {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'past' },
  { id: 'i-have', theme: 'grammar', english: 'I have {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'i-had', theme: 'grammar', english: 'I had {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  // Said only in a grammar point's card: a yes or no question, a case after a preposition or a verb that takes it, and "I'd like to".
  { id: 'is-this', theme: 'grammar', english: 'Is this {}?', slot: ['thing', 'food', 'place'], kind: 'question' },
  { id: 'thinking-about', theme: 'grammar', english: "I'm thinking about the {}.", slot: ['thing', 'place'], kind: 'statement' },
  { id: 'talk-about', theme: 'grammar', english: "We're talking about {}.", slot: ['person'], kind: 'statement' },
  { id: 'helping', theme: 'grammar', english: "I'm helping {}.", slot: ['person'], kind: 'statement' },
  { id: 'id-like-to', theme: 'grammar', english: "I'd like to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  // A point that needs two clauses keeps one slot: the other clause is fixed, so the sentence stays short and only the point's own half changes.
  { id: 'if-tell', theme: 'grammar', english: "If I {}, I'll tell you.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'if-understand', theme: 'grammar', english: "If you {}, you'll understand.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'make-him', theme: 'grammar', english: "I'll make him {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'because-its', theme: 'grammar', english: "Because it's {}.", slot: ['quality'], kind: 'statement' },
  { id: 'because-must', theme: 'grammar', english: "I'm staying because I have to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'think-must', theme: 'grammar', english: 'I think that I have to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'even-though', theme: 'grammar', english: "I'm coming even though I have to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'i-am-doing', theme: 'grammar', english: "I'm {}.", slot: ['action', 'task', 'activity'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'by-mistake', theme: 'grammar', english: "I've {} by mistake.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  // Said only in a Thai grammar point's card, one or two to a point (src/tools/thai/frames.ts).
  { id: 'okay-then', theme: 'grammar', english: "I'll {}, okay?", slot: ['action', 'task'], kind: 'statement', verb: true },
  // Written for the articles, the plurals and the pronouns of Spanish, French, German, Greek and Norwegian (their courses, src/tools/courses/).
  { id: 'a-please', theme: 'grammar', english: 'A {}, please.', slot: ['food', 'thing'], kind: 'statement' },
  { id: 'there-is-a', theme: 'grammar', english: "There's a {} here.", slot: ['thing', 'place'], kind: 'statement' },
  { id: 'the-is-new', theme: 'grammar', english: 'The {} is new.', slot: ['thing', 'place'], kind: 'statement' },
  { id: 'have-a-new', theme: 'grammar', english: 'I have a new {}.', slot: ['thing'], kind: 'statement' },
  // Doing something, apart from liking a thing (`like`): German says one with gern and the other with mögen.
  { id: 'like-to', theme: 'grammar', english: 'I like to {}.', slot: ['activity', 'action'], kind: 'statement', verb: true },
  { id: 'like-many', theme: 'grammar', english: 'I like {} a lot.', slot: ['food', 'thing'], kind: 'statement', inflect: 'plural' },
  { id: 'ill-take-it', theme: 'grammar', english: "The {}? I'll take it.", slot: ['food', 'thing'], kind: 'statement' },
  { id: 'dont-have-it', theme: 'grammar', english: "The {}? I don't have it.", slot: ['thing'], kind: 'statement' },
  { id: 'its-today', theme: 'grammar', english: "It's {} today.", slot: ['quality'], kind: 'statement' },
  { id: 'i-early', theme: 'grammar', english: 'I {} early.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'do-you-early', theme: 'grammar', english: 'Do you {} early?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'hope-you', theme: 'grammar', english: 'I hope you {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'i-am-a', theme: 'grammar', english: "I'm a {}.", slot: ['person'], kind: 'statement' },
  { id: 'this-is', theme: 'grammar', english: 'This is the {}.', slot: ['thing', 'place', 'food'], kind: 'statement' },
  { id: 'i-have-a', theme: 'grammar', english: 'I have a {}.', slot: ['thing', 'person'], kind: 'statement' },
  { id: 'whose', theme: 'grammar', english: 'Whose {} is it?', slot: ['thing'], kind: 'question' },
  { id: 'this-is-my', theme: 'grammar', english: 'This is my {}.', slot: ['thing', 'person'], kind: 'statement' },
  { id: 'this-is-your', theme: 'grammar', english: 'This is your {}.', slot: ['thing', 'person'], kind: 'statement' },
  { id: 'this-is-our', theme: 'grammar', english: 'This is our {}.', slot: ['thing', 'person'], kind: 'statement' },
  { id: 'go-with', theme: 'grammar', english: "I'm going with {}.", slot: ['person'], kind: 'statement' },
  { id: 'its-not', theme: 'grammar', english: "It's not {}.", slot: ['quality'], kind: 'statement' },
  { id: 'its-not-the', theme: 'grammar', english: "It's not the {}.", slot: ['thing', 'food', 'place'], kind: 'statement' },
  { id: 'is-fine', theme: 'grammar', english: '{} is fine.', slot: ['food', 'thing', 'place'], kind: 'statement' },
  { id: 'two-of', theme: 'grammar', english: 'Two {}, please.', slot: ['food', 'thing'], kind: 'statement', inflect: 'plural' },
  { id: 'its-in', theme: 'grammar', english: "It's in the {}.", slot: ['place', 'thing'], kind: 'statement' },
  { id: 'on-the-table', theme: 'grammar', english: 'The {} is on the table.', slot: ['thing'], kind: 'statement' },
  { id: 'under-the-table', theme: 'grammar', english: 'The {} is under the table.', slot: ['thing'], kind: 'statement' },
  { id: 'next-to', theme: 'grammar', english: "It's next to the {}.", slot: ['place'], kind: 'statement' },
  { id: 'in-front-of', theme: 'grammar', english: "It's in front of the {}.", slot: ['place'], kind: 'statement' },
  { id: 'behind', theme: 'grammar', english: "It's behind the {}.", slot: ['place'], kind: 'statement' },
  { id: 'what-will', theme: 'grammar', english: 'What are you going to {}?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'when-will', theme: 'grammar', english: 'When are you going to {}?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'where-do-you', theme: 'grammar', english: 'Where do you {}?', slot: ['action', 'activity'], kind: 'question', verb: true },
  { id: 'bring', theme: 'grammar', english: 'Bring the {}.', slot: ['thing', 'food'], kind: 'statement' },
  { id: 'take-away', theme: 'grammar', english: 'Take the {} with you.', slot: ['thing', 'food'], kind: 'statement' },
  { id: 'isnt-it', theme: 'grammar', english: "It's {}, isn't it?", slot: ['quality'], kind: 'question' },
  { id: 'about-to', theme: 'grammar', english: "I'm about to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'since', theme: 'grammar', english: 'Since {}.', slot: ['time'], kind: 'statement' },
  { id: 'not-very', theme: 'grammar', english: "It's not very {}.", slot: ['quality'], kind: 'statement' },
  { id: 'so', theme: 'grammar', english: "It's so {}!", slot: ['quality'], kind: 'statement' },
  { id: 'can-manage', theme: 'grammar', english: 'Can you manage to {}?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'cant-manage', theme: 'grammar', english: "I can't {} any more.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'x-please', theme: 'grammar', english: '{}, please.', slot: ['quality'], kind: 'statement', inflect: 'comparative' },
  { id: 'while-i', theme: 'grammar', english: 'Someone called while I was {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'for-two-days', theme: 'grammar', english: "I've been {} for two days.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'that-i-like', theme: 'grammar', english: 'The {} I like.', slot: ['thing', 'food', 'place'], kind: 'statement' },
  { id: 'makes-me-happy', theme: 'grammar', english: '{} makes me happy.', slot: ['thing', 'food', 'activity'], kind: 'statement' },
  { id: 'think-ill', theme: 'grammar', english: "I think I'll {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'have-fun', theme: 'grammar', english: 'Have fun {}!', slot: ['action', 'activity'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'pass-me', theme: 'grammar', english: 'Could you pass me the {}?', slot: ['thing', 'food'], kind: 'question' },
  { id: 'for-you', theme: 'grammar', english: "I'll {} it for you.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'try-it', theme: 'grammar', english: 'Try {} it.', slot: ['action'], kind: 'statement', verb: true, inflect: 'gerund' },
  { id: 'got', theme: 'grammar', english: 'I got {}.', slot: ['action'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'take-this', theme: 'grammar', english: "I'll take this {}.", slot: ['thing', 'food'], kind: 'statement' },
  { id: 'how-much-that', theme: 'grammar', english: 'How much is that {}?', slot: ['thing', 'food'], kind: 'question' },
  { id: 'how-much-over-there', theme: 'grammar', english: 'How much is the {} over there?', slot: ['thing', 'food'], kind: 'question' },
  { id: 'want-thing', theme: 'grammar', english: 'Do you want the {}?', slot: ['thing'], kind: 'question' },
  { id: 'too', theme: 'grammar', english: "It's too {}.", slot: ['quality'], kind: 'statement' },
  { id: 'not-yet', theme: 'grammar', english: "I haven't {} yet.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'first', theme: 'grammar', english: "I'll {} first.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'got-to', theme: 'grammar', english: 'I got to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'know-how', theme: 'grammar', english: 'I know how to {}.', slot: ['action'], kind: 'statement', verb: true },
  { id: 'know-how-q', theme: 'grammar', english: 'Do you know how to {}?', slot: ['action'], kind: 'question', verb: true },
  // Written for Polish grammar points' cards (src/tools/polish/frames.ts), so no other language needs to say them.
  { id: 'vocative-thanks', theme: 'grammar', english: 'Thank you, {}!', slot: ['person'], kind: 'statement' },
  { id: 'think-its', theme: 'grammar', english: "I think it's the {}.", slot: ['thing', 'food', 'place'], kind: 'statement' },
  { id: 'one-must', theme: 'grammar', english: 'You have to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'can-here', theme: 'grammar', english: 'You can {} here.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'like-more', theme: 'grammar', english: 'I like {} more than coffee.', slot: ['food'], kind: 'statement' },
  { id: 'like-most', theme: 'grammar', english: 'I like {} most of all.', slot: ['food', 'thing'], kind: 'statement' },
  { id: 'do-you-sir', theme: 'grammar', english: 'Do you {}, sir?', slot: ['action', 'activity'], kind: 'question', verb: true },
  { id: 'do-you-maam', theme: 'grammar', english: "Do you {}, ma'am?", slot: ['action', 'activity'], kind: 'question', verb: true },
  { id: 'drive-to', theme: 'grammar', english: "I'm driving to the {}.", slot: ['place'], kind: 'statement' },
  { id: 'since-must', theme: 'grammar', english: "Since I have to {}, I'm staying home.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'if-time', theme: 'grammar', english: 'If you have time, we can {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'so-i-can', theme: 'grammar', english: "I'm saving up so I can {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  // Written for Russian grammar points' cards (src/tools/russian/frames.ts), so no other language needs to say them.
  { id: 'do-you-stranger', theme: 'grammar', english: 'Excuse me, do you {}?', slot: ['action', 'activity'], kind: 'question', verb: true },
  { id: 'do-you-friend', theme: 'grammar', english: 'Hi, do you {}?', slot: ['action', 'activity'], kind: 'question', verb: true },
  { id: 'book-of', theme: 'grammar', english: "It's {}'s book.", slot: ['person'], kind: 'statement' },
  { id: 'five-of', theme: 'grammar', english: 'Five {}, please.', slot: ['food', 'thing'], kind: 'statement', inflect: 'plural' },
  { id: 'these-are', theme: 'grammar', english: 'These are {}.', slot: ['thing', 'food', 'place'], kind: 'statement', inflect: 'plural' },
  { id: 'she-has', theme: 'grammar', english: 'She has already {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'participle' },
  { id: 'work-as', theme: 'grammar', english: 'I work as a {}.', slot: ['person'], kind: 'statement' },
  { id: 'calling', theme: 'grammar', english: "I'm calling {}.", slot: ['person'], kind: 'statement' },
  { id: 'cant-here', theme: 'grammar', english: "You can't {} here.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'walk-every-day', theme: 'grammar', english: 'I walk to the {} every day.', slot: ['place'], kind: 'statement' },
  { id: 'drive-every-day', theme: 'grammar', english: 'I drive to the {} every day.', slot: ['place'], kind: 'statement' },
  { id: 'hurt-many', theme: 'grammar', english: 'My {} hurt.', slot: ['thing'], kind: 'statement', inflect: 'plural' },
  // Feelings about someone or something: the slot is who or what the feeling is about.
  { id: 'proud-of', theme: 'people', english: "I'm proud of {}.", slot: ['person'], kind: 'statement' },
  { id: 'angry-at', theme: 'people', english: "I'm angry at {}.", slot: ['person'], kind: 'statement' },
  { id: 'jealous-of', theme: 'people', english: "I'm jealous of {}.", slot: ['person'], kind: 'statement' },
  { id: 'trust', theme: 'people', english: 'I trust {}.', slot: ['person'], kind: 'statement' },
  { id: 'sorry-for', theme: 'people', english: 'I feel sorry for {}.', slot: ['person'], kind: 'statement' },
  { id: 'annoyed-by', theme: 'people', english: "I'm annoyed by {}.", slot: ['person'], kind: 'statement' },
  { id: 'afraid-of', theme: 'people', english: "I'm afraid of {}.", slot: ['thing', 'person'], kind: 'statement' },
  { id: 'hate', theme: 'people', english: 'I hate {}.', slot: ['food', 'thing', 'activity'], kind: 'statement' },
  { id: 'dont-like', theme: 'people', english: "I don't like {}.", slot: ['food', 'thing', 'activity'], kind: 'statement' },
  { id: 'sick-of', theme: 'people', english: "I'm sick of {}.", slot: ['food', 'thing', 'activity'], kind: 'statement' },
  { id: 'interested-in', theme: 'people', english: "I'm interested in {}.", slot: ['thing', 'activity'], kind: 'statement' },
  { id: 'hooked-on', theme: 'people', english: "I'm hooked on {}.", slot: ['food', 'thing', 'activity'], kind: 'statement' },
  { id: 'accustomed-to', theme: 'people', english: "I'm used to the {}.", slot: ['food', 'place', 'thing'], kind: 'statement' },
  { id: 'craving', theme: 'people', english: "I'm craving {}.", slot: ['food'], kind: 'statement' },
  // Feelings about doing something: the slot is a verb.
  { id: 'afraid-to', theme: 'people', english: "I'm afraid to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'afraid-ill', theme: 'people', english: "I'm afraid I'll {}.", slot: ['task', 'action'], kind: 'statement', verb: true },
  { id: 'too-lazy', theme: 'people', english: "I'm too lazy to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'glad-to', theme: 'people', english: "I'm glad I got to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'thanks-for', theme: 'people', english: 'Thank you for {}.', slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'gerund' },
  // Introducing yourself. A name isn't a word anyone studies, so the pattern brings its own (`FramePattern.names`); where you're from is a country or a city you know.
  { id: 'my-name-is', theme: 'people', english: 'My name is {}.', slot: ['person'], kind: 'statement' },
  { id: 'im-from', theme: 'people', english: "I'm from {}.", slot: ['place'], kind: 'statement' },
  { id: 'thanks-for-the', theme: 'people', english: 'Thank you for the {}.', slot: ['thing', 'food'], kind: 'statement' },
  { id: 'wish-you', theme: 'people', english: 'I wish you {}.', slot: ['thing'], kind: 'statement' },
  // How someone feels: the slot takes a feeling (tired, happy, hungry), which is its own kind of word so "I feel ___" is never asked with "expensive".
  { id: 'feel', theme: 'people', english: 'I feel {}.', slot: ['feeling'], kind: 'statement' },
  { id: 'very', theme: 'people', english: "I'm very {}.", slot: ['feeling'], kind: 'statement' },
  { id: 'a-little', theme: 'people', english: "I'm a little {}.", slot: ['feeling'], kind: 'statement' },
  { id: 'not-feeling', theme: 'people', english: "I'm not {}.", slot: ['feeling'], kind: 'statement' },
  { id: 'no-longer', theme: 'people', english: "I'm not {} anymore.", slot: ['feeling'], kind: 'statement' },
  { id: 'starting-to', theme: 'people', english: "I'm starting to feel {}.", slot: ['feeling'], kind: 'statement' },
  { id: 'you-look', theme: 'people', english: 'You look {}.', slot: ['feeling'], kind: 'statement' },
  { id: 'are-you', theme: 'people', english: 'Are you {}?', slot: ['feeling'], kind: 'question' },
  { id: 'still-feeling', theme: 'people', english: 'Are you still {}?', slot: ['feeling'], kind: 'question' },
  { id: 'why-are-you', theme: 'people', english: 'Why are you {}?', slot: ['feeling'], kind: 'question' },
  // Said of a part of the body: Russian says it in a grammar point's card, Thai (ปวดหัว) as a frame of its own.
  { id: 'hurts', theme: 'people', english: 'My {} hurts.', slot: ['thing'], kind: 'statement' },
  // Everyday sentences written for Thai (src/tools/thai/frames.ts), in the units of its course; another language can say any of them.
  // What the units promise: living with someone, making a plan for a day, a taxi and a bus, how often, what you can't eat, what a word means.
  { id: 'live-with', theme: 'people', english: 'I live with {}.', slot: ['person'], kind: 'statement' },
  { id: 'see-you', theme: 'time', english: 'See you {}.', slot: ['time'], kind: 'statement' },
  { id: 'take-me-to', theme: 'go', english: 'Take me to the {}, please.', slot: ['place'], kind: 'statement' },
  { id: 'bus-goes-to', theme: 'go', english: 'Does this bus go to the {}?', slot: ['place'], kind: 'question' },
  { id: 'do-you-often', theme: 'people', english: 'Do you {} often?', slot: ['action', 'task', 'activity'], kind: 'question', verb: true },
  { id: 'cant-eat', theme: 'order', english: "I can't eat {}.", slot: ['food'], kind: 'statement' },
  { id: 'what-means', theme: 'help', english: 'What does "{}" mean?', slot: ['thing', 'food', 'place', 'quality'], kind: 'question' },
  // Asking what's allowed, needed or possible, and how.
  { id: 'can-i-here', theme: 'help', english: 'Can I {} here?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'cannot', theme: 'grammar', english: "I can't {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'dont-have-to', theme: 'grammar', english: "You don't have to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'do-i-have-to', theme: 'grammar', english: 'Do I have to {}?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'how-do-i', theme: 'help', english: 'How do I {} it?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'probably', theme: 'describe', english: "It's probably {}.", slot: ['quality'], kind: 'statement' },
  { id: 'not-at-all', theme: 'describe', english: "It's not {} at all.", slot: ['quality'], kind: 'statement' },
  // "One that's cheaper" rather than "a cheaper one", which would have to say "an easier one".
  { id: 'one-thats', theme: 'order', english: "Do you have one that's {}?", slot: ['quality'], kind: 'question', inflect: 'comparative' },
  { id: 'out-of', theme: 'order', english: "We're out of {}.", slot: ['food', 'thing'], kind: 'statement' },
  { id: 'borrow', theme: 'help', english: 'Can I borrow the {}?', slot: ['thing'], kind: 'question' },
  { id: 'recommend', theme: 'go', english: 'Can you recommend a {}?', slot: ['place'], kind: 'question' },
  { id: 'waiting-for', theme: 'people', english: "I'm waiting for {}.", slot: ['person'], kind: 'statement' },
  { id: 'what-doing', theme: 'people', english: 'What is {} doing?', slot: ['person'], kind: 'question' },
  // Small words that are hard to learn alone, each in the sentence it's most often heard in.
  { id: 'forgot-to', theme: 'grammar', english: 'I forgot to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'go-ahead', theme: 'help', english: 'Go ahead and {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'first-then-go', theme: 'grammar', english: "I'll {} first, then go.", slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'again', theme: 'help', english: 'Could you {} again?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'every-day', theme: 'time', english: 'I {} every day.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'before-bed', theme: 'time', english: 'I {} before bed.', slot: ['action', 'task', 'activity'], kind: 'statement', verb: true },
  { id: 'ready-to', theme: 'help', english: 'Are you ready to {}?', slot: ['action', 'task'], kind: 'question', verb: true },
  { id: 'refuses-to', theme: 'grammar', english: 'He refuses to {}.', slot: ['action', 'task'], kind: 'statement', verb: true },
  { id: 'didnt-mean-to', theme: 'grammar', english: "I didn't mean to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  // Two clauses with one slot, as `if-tell` has: the other half is fixed.
  { id: 'tired-because', theme: 'grammar', english: "I'm tired because I {}.", slot: ['action', 'task'], kind: 'statement', verb: true, inflect: 'past' },
  { id: 'cant-go-because', theme: 'grammar', english: "I can't go because I have to {}.", slot: ['action', 'task'], kind: 'statement', verb: true },
  // Written for Japanese, whose describing words have a past of their own (暑かったです).
  { id: 'it-was', theme: 'grammar', english: 'It was {}.', slot: ['quality'], kind: 'statement' },
];

/**
 * The frames in use: the app's own (`BUILTIN_FRAMES`) and the owner's added ones (userFrames.ts), which replace them
 * in place through `replaceFrames` once the collection is read, so every module that holds `FRAMES` sees the change.
 */
const liveFrames: Frame[] = [...BUILTIN_FRAMES];
export const FRAMES: readonly Frame[] = liveFrames;
export const builtinFrameIds = (): string[] => BUILTIN_FRAMES.map((f) => f.id);

/** Every form a pattern asks for: its own, and those of the other ways to say it (`also`). */
export const formsAsked = (p: FramePattern): string[] => [p, ...(p.also ?? [])].flatMap((x) => (x.form ? [x.form] : []));

/** Every form of a word the app's own patterns ask for, by language (`FramePattern.form`): each is a line of that language's Forms field. */
export const builtinFormLabels = (): Partial<Record<Language, string[]>> =>
  Object.fromEntries(Object.entries(BUILTIN_PATTERNS).map(([l, patterns]) => [l, [...new Set(Object.values(patterns).flatMap(formsAsked))]]).filter(([, labels]) => labels.length));

/**
 * The frames written only for a grammar point's card: each language that says one names a point for it (`FramePattern.point`), so no language has it as a frame of its own.
 * Read from the patterns as given, so one said only for a speaker (Polish chciałbym) stays a point's whether or not a speaker has been chosen.
 */
export const pointOnlyFrameIds = (): string[] => FRAMES.filter((f) => {
  const said = Object.values(givenPatterns).flatMap((patterns) => patterns?.[f.id] ?? []);
  return said.length > 0 && said.every((p) => !!p.point);
}).map((f) => f.id);

/** What a frames step's id starts with: `frames-<language>-<frame id>`, written into its card. */
export const FRAMES_STEP_PREFIX = 'frames-';

/** The slot in an English prompt, with the article before it that an English phrase of the learner's own replaces (`eng::`). */
export const ENGLISH_SLOT = /(the |any )?\{\}/;

/** A note's tag giving its English phrase when the meaning with the prompt's article reads wrong: `eng::some_water`, `eng::open_it`. Underscores are spaces. */
export const ENGLISH_TAG_PREFIX = 'eng::';
export const englishOverride = (tags: readonly string[]): string | undefined => {
  const tag = tags.find((t) => t.toLowerCase().startsWith(ENGLISH_TAG_PREFIX) && t.length > ENGLISH_TAG_PREFIX.length);
  return tag?.slice(ENGLISH_TAG_PREFIX.length).replace(/_/g, ' ');
};

/** A verb note's tag saying it takes an object (delete, open, buy): a frame says it with one ("I'm going to delete it.") because "I'm going to delete." reads as unfinished. */
export const TRANSITIVE_TAG = 'trans';
export const isTransitive = (tags: readonly string[]): boolean => tags.some((t) => t.toLowerCase() === TRANSITIVE_TAG);

/**
 * A note's tag for a sentence its word reads oddly in, by the sentence's id: `odd::going-to`. The learner adds it from
 * Review ("This sentence is odd"), and the word is left out of that sentence from then on (`fitsSlot`). It's a tag so
 * that it syncs, can be taken off in the note editor, and is where the MCP finds what to mend (`odd_sentences`).
 */
export const ODD_TAG_PREFIX = 'odd::';
export const oddTag = (frameId: string): string => `${ODD_TAG_PREFIX}${frameId}`;
/** The ids of the sentences a note's tags leave its word out of. Tags compare without case, as Anki's do. */
export const oddFrames = (tags: readonly string[]): string[] =>
  tags.map((t) => t.toLowerCase()).filter((t) => t.startsWith(ODD_TAG_PREFIX) && t.length > ODD_TAG_PREFIX.length).map((t) => t.slice(ODD_TAG_PREFIX.length));

/** The gap in a pattern's text and its romanization. */
export const GAP = '_';

/**
 * The forms of a word a pattern can ask for, by the label an Omnilanguage verb note's Forms field gives them
 * ("te-form · plain: 食べて / たべて"). A Japanese describing word has some of the same lines (高くないです), and two forms of its
 * own (`ADJECTIVE_FORM_LABELS`). A word without the form is not offered to the pattern.
 */
export const JAPANESE_FORM_LABELS = ['te-form · plain', 'negative · plain', 'past · plain', 'desire · plain', 'polite · present', 'polite · past', 'polite · negative', 'polite · past negative', 'negative · plain past', 'volitional · polite', 'conditional · たら', 'conditional · ば', 'causative · plain', 'desire · negative', 'desire · past', 'causative · polite', 'volitional · plain', 'polite · stem', 'negative · stem'] as const;

/** A verb's past participle, the form its perfect is made with (j'ai parlé, jeg har spist, ich habe gesagt). */
const PERFECT_FORM = 'perfect · participle';

const persons = (groups: readonly string[], who: readonly string[]): string[] => groups.flatMap((g) => who.map((p) => `${g} · ${p}`));

/**
 * The forms of a verb a pattern can ask for in each language whose verb notes carry them, by the label of the Forms
 * field's line: the tables the MCP fills the field from (server/mcp forms.py, whose tests hold this list to them).
 * A language not here has no verb forms in its notes, so its patterns take the word as it is written.
 */
export const FORM_LABELS: Partial<Record<Language, readonly string[]>> = {
  ja: JAPANESE_FORM_LABELS,
  es: [...persons(['present', 'preterite', 'imperfect', 'future', 'conditional', 'present subjunctive'], ['yo', 'tú', 'él', 'nosotros', 'vosotros', 'ellos']), PERFECT_FORM, 'progressive · gerund', 'imperative · tú'],
  pl: [...persons(['present'], ['ja', 'ty', 'on', 'my', 'wy', 'oni']), ...persons(['past'], ['ja (m)', 'ja (f)', 'on', 'ona', 'oni', 'one']), 'imperative · ty'],
  ru: [...persons(['present'], ['я', 'ты', 'он', 'мы', 'вы', 'они']), ...persons(['past'], ['он', 'она', 'оно', 'они']), ...persons(['future'], ['я', 'ты', 'он', 'мы', 'вы', 'они']), 'imperative · ты'],
  de: [...persons(['present', 'past', 'subjunctive II'], ['ich', 'du', 'er', 'wir', 'ihr', 'sie']), PERFECT_FORM, 'imperative · du'],
  el: persons(['present', 'past', 'imperfect', 'future', 'subjunctive', 'perfect', 'pluperfect'], ['εγώ', 'εσύ', 'αυτός', 'εμείς', 'εσείς', 'αυτοί']),
  fr: [...persons(['present', 'imperfect', 'future', 'conditional', 'subjunctive'], ['je', 'tu', 'il', 'nous', 'vous', 'ils']), PERFECT_FORM, 'imperative · tu'],
  nb: ['present · jeg', 'past · jeg', PERFECT_FORM, 'imperative · du'],
};

/**
 * The case forms of a noun a pattern can ask for (Nie mam _ takes `genitive · singular`: nie mam kawy), in each language
 * whose noun notes carry them, by the Forms field's line: the noun tables the MCP fills it from (server/mcp forms.py's
 * POLISH_CASES and the rest, which its tests hold this list to), the cases the case cards ask (`CASE_LADDERS`).
 */
export const CASE_FORM_LABELS: Partial<Record<Language, readonly string[]>> = {
  pl: persons(['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'vocative'], ['singular', 'plural']),
  ru: persons(['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'prepositional'], ['singular', 'plural']),
  el: persons(['nominative', 'genitive', 'accusative', 'vocative'], ['singular', 'plural']),
};

/** The form a Spanish or a French noun's plural goes by (`NOUN_FORM_LABELS`): no line of its Forms field, but its Plural field or the rule for it (`src/core/plural.ts`). */
export const PLURAL_FORM = 'plural';

/**
 * The other forms of a noun a pattern can ask for, in the languages with no case cards: German's cases (den Studenten) and
 * Norwegian's definite and plurals (bilen, biler) are lines of the Forms field, as `CASE_FORM_LABELS`' are.
 */
export const NOUN_FORM_LABELS: Partial<Record<Language, readonly string[]>> = {
  es: [PLURAL_FORM],
  fr: [PLURAL_FORM],
  de: persons(['nominative', 'genitive', 'dative', 'accusative'], ['singular', 'plural']),
  nb: ['definite · singular', 'indefinite · plural', 'definite · plural'],
};

/**
 * The forms of a describing word a pattern can ask for: the Entry is its masculine, and Greek says what a thing is like in the
 * neuter when it hasn't been named ("Είναι ακριβό", "It's expensive"). A Japanese one changes before a noun (静かな店) and
 * before すぎます (高すぎます). Lines of an adjective's Forms field, or made from them (`DERIVED_FORMS`).
 */
export const ADJECTIVE_FORM_LABELS: Partial<Record<Language, readonly string[]>> = { el: ['nominative · neuter'], ja: ['before a noun · plain', 'adjective · stem'] };

/** Every form a pattern can ask for in a language (`FramePattern.form`): a verb's (`FORM_LABELS`), a noun's (`CASE_FORM_LABELS`, `NOUN_FORM_LABELS`) or a describing word's (`ADJECTIVE_FORM_LABELS`). */
export const patternForms = (language: Language): readonly string[] => [...(FORM_LABELS[language] ?? []), ...(CASE_FORM_LABELS[language] ?? []), ...(NOUN_FORM_LABELS[language] ?? []), ...(ADJECTIVE_FORM_LABELS[language] ?? [])];

/**
 * Forms only another way to say a frame asks for (`FramePattern.also`): 読めます beside 読むことができます. They're apart from
 * `FORM_LABELS` because each group there is a tense with cards of its own (`TENSE_LADDERS`), and these have none.
 */
export const ALSO_FORM_LABELS: Partial<Record<Language, readonly string[]>> = { ja: ['potential · plain', 'potential · polite', 'potential · polite negative'] };

/** How a form a note's Forms field doesn't list is made from one it does. */
interface DerivedForm {
  from: string;
  /** The ending taken off the written form and its reading. A form with none of these endings has no such form. */
  drop: readonly string[];
  /** What goes on in its place. */
  add: string;
  /** Not made for a word whose other form ends so, or whose own is written this way. */
  unless?: { form: string; ends: string; written: RegExp };
}

/**
 * Forms a note's Forms field doesn't list, made from one it does: たい changes like an い adjective, so 食べたい gives
 * 食べたくない and 食べたかった.
 */
export const DERIVED_FORMS: Readonly<Record<string, DerivedForm>> = {
  'desire · negative': { from: 'desire · plain', drop: ['い'], add: 'くない' },
  'desire · past': { from: 'desire · plain', drop: ['い'], add: 'かった' },
  // Every causative is a る verb (食べさせる, 行かせる), so its polite form is made the same way for all.
  'causative · polite': { from: 'causative · plain', drop: ['る'], add: 'ます' },
  // Every potential is a る verb too: 読める gives 読めます and 読めません.
  'potential · polite': { from: 'potential · plain', drop: ['る'], add: 'ます' },
  'potential · polite negative': { from: 'potential · plain', drop: ['る'], add: 'ません' },
  // 食べ方. A verb with する has 仕方 in place of it (運転の仕方, not 運転し方), and one written with its object says の (薬の飲み方).
  'polite · stem': { from: 'polite · present', drop: ['ます'], add: '', unless: { form: 'negative · plain', ends: 'しない', written: /.[をにが]./ } },
  // 食べなければ, 食べなくても.
  'negative · stem': { from: 'negative · plain', drop: ['ない'], add: '' },
  // An い adjective goes before a noun as it is (高い店); a な adjective's な has a line of its own.
  'before a noun · plain': { from: 'polite · present', drop: ['です'], add: '' },
  // 高すぎます, 静かすぎます, and よすぎます, which is why it isn't made from いい.
  'adjective · stem': { from: 'negative · plain', drop: ['くない', 'じゃない'], add: '' },
};

/** The lines of a Forms field that `label` needs read: its own, or the ones it is made from. */
export const linesFor = (label: string): string[] => {
  const rule = DERIVED_FORMS[label];
  return [label, ...(rule ? [rule.from] : []), ...(rule?.unless ? [rule.unless.form] : [])];
};

/** `forms` with each derived form `wanted` asks for added, where the form it is made from is there and ends as expected. */
export function withDerivedForms(forms: FrameFiller['forms'], wanted: ReadonlySet<string>): FrameFiller['forms'] {
  if (!forms) return forms;
  const out = { ...forms };
  for (const [label, { from: source, drop, add, unless }] of Object.entries(DERIVED_FORMS)) {
    const from = forms[source];
    if (!wanted.has(label) || out[label] || !from) continue;
    if (unless && (forms[unless.form]?.text.endsWith(unless.ends) || unless.written.test(from.text))) continue;
    const change = (t: string): string | undefined => {
      const ending = drop.find((d) => t.endsWith(d) && t.length > d.length);
      return ending && `${t.slice(0, -ending.length)}${add}`;
    };
    const text = change(from.text);
    const roman = from.roman && change(from.roman);
    if (text) out[label] = { text, ...(roman ? { roman } : {}) };
  }
  return out;
}

/**
 * How one language says a frame. A language can also differ from the shared frame in what it asks
 * and what fits: set `english`, `slot` or `kind` when this language doesn't say it the way English
 * does (Thai asks for something with ขอ, a request that takes ค่ะ and not คะ, though English asks a question).
 */
export interface FramePattern {
  /** The sentence with `_` where the word goes, written as the language writes it (Thai has no spaces to add). */
  text: string;
  /** Under it, for a language not written in Latin letters: the same with `_` where the word's own romanization goes. */
  roman?: string;
  english?: string;
  slot?: readonly FrameCategory[];
  kind?: SentenceKind;
  verb?: boolean;
  inflect?: EnglishForm;
  /** Under it, for a language whose words change with the sentence (a Japanese or a Spanish verb, a Polish noun): which form of the word goes in the slot, as the note's Forms field labels it (`te-form · plain`, `preterite · yo`, `genitive · singular`). A word without that form does not fit. One of the language's `patternForms`. */
  form?: string;
  /**
   * What to know about the pattern, shown on its card's first showing (the frame's lesson, `src/tools/frameLesson.ts`) and from the
   * card's menu, written like a grammar point's page (docs/grammar.md, `explanation`): what it's for in plain English, with `**...**` around
   * the language's own words, then example sentences on lines of their own (`> **Muszę** iść. = I have to go.`), and the same again for
   * anything else worth knowing, blank lines between. Optional: a frame with none still opens with its pattern and examples.
   */
  lesson?: string;
  /**
   * The grammar point this pattern is practice for (`ja.tai`, src/core/grammar.ts), one of the catalog's in the pattern's own language. The point's
   * card in Review asks it (grammarCards.ts), and it gets no frames card of its own. Only a sentence that is the point and
   * nothing more names one: a pattern that adds a word with a meaning of its own ("still", "can", "might") is a frame of
   * its own, with its own card, though it uses the point's form (the owner's choice, 2 December 2026). `later` marks a negative or past
   * sentence of the point, which joins the card once the plain one has settled.
   */
  point?: string;
  later?: boolean;
  /**
   * The sentence for each gender of the slot's word, where the words around it agree with it (Spanish "La _ es mi
   * favorita", Greek's article): then only a word whose Gender field gives one of these genders fits, and the word goes
   * in without an article of its own. `text` and `roman` above stay the masculine's, for listing the frame.
   */
  genders?: Partial<Record<Gender, { text: string; roman?: string }>>;
  /**
   * Only a verb of this aspect fits (Polish "Będę _" takes an imperfective one), read from its note's `perfective` or
   * `imperfective` tag (`aspectOfTags`); a verb with neither tag doesn't. Set in the app's own patterns only.
   */
  aspect?: Aspect;
  /**
   * The slot's word is said with its classifier and this word: a number before the classifier (Thai's กาแฟสองแก้ว,
   * "two cups of coffee", with สอง), or with `last` a word after it, as นี้ and นั้น come (เสื้อตัวนี้, "this shirt").
   * Only a word whose note's Classifier field gives a Thai one fits (`FrameFiller.classifier`). Set in the app's own
   * patterns only.
   */
  counted?: { text: string; roman: string; last?: boolean };
  /** The slot's word is said twice (Thai's ช้าๆ, "slowly"), as Thai doubles a word to soften it or to make it say how. Set in the app's own patterns only. */
  doubled?: boolean;
  /**
   * The sentence for a verb that takes an object, with the pronoun before the slot ("Je vais le _"): a verb whose note
   * has the `trans` tag (`FrameFiller.transitive`) is said with it, and is not offered to a verb frame that has none, since
   * the English would say "it" and the sentence in this language would leave it out, unless leaving it out is how the
   * language says it (`DROPS_OBJECT`). Set in the app's own patterns only.
   */
  withObject?: { text: string; roman?: string };
  /**
   * The sentence for a time the English calls "last" ("Since last week."), where `text` says it of a named one (Thai's
   * ตั้งแต่_, with ที่แล้ว after a week). Without it a pattern whose English adds "last" takes only a named time
   * (`addsLast`), or the answer would leave out what the prompt asks. Set in the app's own patterns only.
   */
  last?: { text: string; roman?: string };
  /**
   * The names this pattern is said with, in place of words from the deck ("Nazywam się _"): people's names, which nobody
   * has a card for. The frame then waits for no words. `english` is the name as the English prompt spells it, where that
   * isn't `text`, and `noun` what kind of word that is, where it isn't a name ("I work as a doctor."). Set in the app's own
   * patterns only.
   */
  names?: readonly { text: string; roman?: string; english?: string; noun?: EnglishNoun }[];
  /**
   * Only a common noun fits, not a country or a city (`en::name`), where the English takes one and this language's
   * sentence doesn't: Polish "Idę do _" is going on foot, and Spanish "El _ es mi favorito" has an article a name goes
   * without. Set in the app's own patterns only.
   */
  commonNouns?: true;
  /**
   * Only what isn't alive fits: Japanese says that an animal is there with いる, and that a thing is with ある. Goes by the
   * meaning (`isAnimal`). Set in the app's own patterns only.
   */
  inanimate?: true;
  /**
   * Only nouns that count this way in English (their `en::` tag) fit, where the language says the others another way: Spanish
   * "¿Tienen _?" has no article before a mass noun (¿Tienen leche?), and one before a thing that can be counted. Set in the
   * app's own patterns only.
   */
  nouns?: readonly EnglishNoun[];
  /**
   * Said of nobody in particular, though its English says "you": a reflexive verb keeps the pronoun it's listed with (Spanish's
   * "Hay que irse"), or, with `none`, doesn't fit, where the sentence has a se already and can't take another ("Se puede _"). Set
   * in the app's own patterns only.
   */
  impersonal?: 'se' | 'none';
  /** The only words this pattern takes, by the word as written, where their kind says too little: Russian's "В прошлую _" is for the days of the week, never a week or a year. Set in the app's own patterns only. */
  only?: readonly string[];
  /** Words this pattern does not take though their kind fits (a Japanese motion verb in ている means it has arrived, not that it is under way), by the word as written. Set in the app's own patterns only. */
  skip?: readonly string[];
  /**
   * The sentence for each speaker, where the learner says it about themselves and its words change with who speaks
   * (Polish "Już zrobiłem" or "Już zrobiłam"): what's here replaces `text`, `roman` and `form` for a learner who chose
   * those forms (Speaking about yourself, src/core/speaker.ts, through `setSpeakerForms`), and the pattern is left out
   * until a choice is made. `text`, `roman` and `form` above stay the masculine's, for listing the frame. Set in the
   * app's own patterns only.
   */
  speakers?: Partial<Record<Speaker, { text: string; roman?: string; form?: string }>>;
  /**
   * The other ways the app teaches to say the same sentence with the same word (Thai's กำลังหา_อยู่ and กำลังหา_ beside
   * หา_อยู่), listed under the answer as "Also said" and counted right when said or typed: a learner who says one has to be
   * able to tell they got it. Only what a grammar page, a lesson, a course or another frame in this language teaches, right for every
   * word the pattern takes. Not a pronoun that could be added or left out, a word order nobody teaches, or a synonym of the
   * slot's word. Set in the app's own patterns only.
   */
  also?: readonly AlsoSaid[];
}

/**
 * Another way to say a pattern's sentence (`FramePattern.also`). It stands on its own: a sentence that agrees with the word or has
 * a pronoun for its object gives its own `genders` or `withObject`, and one with no way to say the word is left off the list.
 */
export interface AlsoSaid extends Pick<FramePattern, 'text' | 'roman' | 'kind' | 'genders' | 'withObject' | 'last' | 'speakers' | 'impersonal' | 'only' | 'skip'> {
  /** The form of the word it takes, where that isn't the pattern's own: null for the word as its note has it (Spanish "Voy a _" beside a future). */
  form?: string | null;
  /** When it's said this way, if that needs saying ("More formal"), shown under it. */
  note?: string;
}

/** The patterns the app ships, by language and frame. */
export const BUILTIN_PATTERNS: Readonly<Partial<Record<Language, Readonly<Record<string, FramePattern>>>>> = { th: THAI_FRAMES, ja: JAPANESE_FRAMES, es: SPANISH_FRAMES, fr: FRENCH_FRAMES, de: GERMAN_FRAMES, pl: POLISH_FRAMES, nb: NORWEGIAN_FRAMES, el: GREEK_FRAMES, ru: RUSSIAN_FRAMES };

type Patterns = Partial<Record<Language, Record<string, FramePattern>>>;

/** Speaking about yourself, as `setSpeakerForms` was last told: null until the learner chooses. */
let speaker: Speaker | null = null;
/** The patterns as given, before each is said for `speaker` (`FramePattern.speakers`). */
let givenPatterns: Patterns = Object.fromEntries(Object.entries(BUILTIN_PATTERNS).map(([l, p]) => [l, { ...p }]));

/** A sentence as `speaker` says it: one with `speakers` takes theirs, and there is none before the choice is made. */
function bySpeaker<T extends FramePattern | AlsoSaid>(said: T): T | undefined {
  if (!said.speakers) return said;
  const own = speaker ? said.speakers[speaker] : undefined;
  return own && { ...said, text: own.text, roman: own.roman, form: own.form };
}

/** The patterns as `speaker` says them (`bySpeaker`), the other ways to say each included. One with no sentence for them is left out. */
function saidByNow(patterns: Patterns): Patterns {
  return Object.fromEntries(Object.entries(patterns).map(([l, byFrame]) => [l, Object.fromEntries(Object.entries(byFrame ?? {}).flatMap(([id, p]) => {
    const said = bySpeaker(p);
    return said ? [[id, said.also ? { ...said, also: said.also.flatMap((a) => bySpeaker(a) ?? []) } : said]] : [];
  }))]));
}

const livePatterns: Patterns = saidByNow(givenPatterns);
export const FRAME_PATTERNS: Partial<Record<Language, Readonly<Record<string, FramePattern>>>> = livePatterns;

const listeners = new Set<() => void>();

/** Calls `listener` whenever the frames in use are replaced (skills.ts rebuilds its steps). Returns the way to stop. */
export function onFramesChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The built-in frames in use again, or with the owner's added (userFrames.ts `applyUserFrames`): every holder of `FRAMES` and `FRAME_PATTERNS` sees it. */
export function replaceFrames(frames: readonly Frame[], patterns: Partial<Record<Language, Record<string, FramePattern>>>): void {
  liveFrames.length = 0;
  liveFrames.push(...frames);
  givenPatterns = patterns;
  sayPatterns();
}

function sayPatterns(): void {
  for (const k of Object.keys(livePatterns)) delete livePatterns[k as Language];
  Object.assign(livePatterns, saidByNow(givenPatterns));
  listeners.forEach((l) => l());
}

/**
 * Speaking about yourself (src/core/speaker.ts), which the patterns with `speakers` follow, and which Which word fits
 * draws by (`speakerForms`). Set by the app whenever the choice is read or changed (src/ui/speakerPref.ts).
 */
export function setSpeakerForms(next: Speaker | null): void {
  if (next === speaker) return;
  speaker = next;
  sayPatterns();
}

/**
 * A frame's pattern as given, for any speaker (`speakers` not applied): what an Anki card's back lists, which mustn't
 * change with the choice, since the MCP writes the same backs from the catalog (server/mcp/franki_mcp/skills.py).
 */
export const givenPattern = (language: Language, frameId: string): FramePattern | undefined => givenPatterns[language]?.[frameId];

/** The choice `setSpeakerForms` was last given: null until the learner makes one. */
export const speakerForms = (): Speaker | null => speaker;

/** The app's own frames and patterns, copied, for `applyUserFrames` to add to. */
export const builtinFrames = (): { frames: Frame[]; patterns: Partial<Record<Language, Record<string, FramePattern>>> } => ({
  frames: [...BUILTIN_FRAMES],
  patterns: Object.fromEntries(Object.entries(BUILTIN_PATTERNS).map(([l, p]) => [l, { ...p }])) as Partial<Record<Language, Record<string, FramePattern>>>,
});

/** A polite ending said after a sentence. */
export interface Ending { text: string; roman: string }

/**
 * The polite endings a language has, by the learner's choice in Settings, Speaking (Speaking about yourself, as `Particle`: ครับ or ค่ะ), which Lessons,
 * Situations and Cram already follow. Said differently after a question and after a statement. A language not here has none.
 */
export const ENDINGS: Partial<Record<Language, Record<Particle, { statement: Ending; question: Ending }>>> = { th: THAI_ENDINGS };

export const frameById = (id: string): Frame | undefined => FRAMES.find((f) => f.id === id);

/** A language's pattern for a frame, with what it overrides worked out. */
export interface FrameSaying { frame: Frame; pattern: FramePattern; english: string; slot: readonly FrameCategory[]; kind: SentenceKind; verb: boolean; inflect: EnglishForm | undefined; form: string | undefined; /** The sentence says there is one of its noun: a singular case, or an article or another word that agrees with one. */ singular: boolean; /** The language leaves out an object that is understood (`DROPS_OBJECT`). */ dropsObject: boolean; /** Verbs no sentence of the language takes (`NEVER_ALONE`). */ leftOut?: readonly string[] }

export function frameSaying(language: Language, frameId: string): FrameSaying | undefined {
  const frame = frameById(frameId);
  return frame && sayingOf(language, frame);
}

/**
 * The languages that leave out an object everyone understands, so a verb that takes one is said alone where English says "it":
 * อยากซื้อ and 買いたいです are both "I want to buy it." The others need the pronoun, from a pattern's `withObject`.
 */
const DROPS_OBJECT: readonly Language[] = ['th', 'ja'];

/**
 * Verbs that can't be said alone where their English can, by the word as written, so no sentence takes them: French aller
 * needs a place or y ("I want to go." is "Je veux y aller."), and penser what you think ("I have to think." is réfléchir).
 */
const NEVER_ALONE: Partial<Record<Language, readonly string[]>> = { fr: ['aller', 'penser'] };

function sayingOf(language: Language, frame: Frame): FrameSaying | undefined {
  const pattern = FRAME_PATTERNS[language]?.[frame.id];
  if (!pattern) return undefined;
  return { frame, pattern, english: pattern.english ?? frame.english, slot: pattern.slot ?? frame.slot, kind: pattern.kind ?? frame.kind, verb: pattern.verb ?? frame.verb ?? false, inflect: pattern.inflect ?? frame.inflect, form: pattern.form, singular: !!pattern.form?.endsWith(' · singular') || (!!pattern.genders && (pattern.inflect ?? frame.inflect) !== 'plural'), dropsObject: DROPS_OBJECT.includes(language), leftOut: NEVER_ALONE[language] };
}

/** The frames a language says, in the order of `FRAMES`. */
export const framesIn = (language: Language): FrameSaying[] => FRAMES.flatMap((f) => sayingOf(language, f) ?? []);

/** A word of the learner's that can go in a slot. Kept whole in the question, so a kept round shows the same after the note is edited. */
export interface FrameFiller {
  /** The note's id, so a word isn't asked twice in a row. */
  id: string;
  text: string;
  roman?: string;
  meaning: string;
  categories: FrameCategory[];
  /** The note's own English for the sentence (`englishOverride`), used whole in place of the meaning and the prompt's article. */
  english?: string;
  /** How the word behaves in English as a noun, from its note's `en::` tag (englishNouns.ts). */
  noun?: EnglishNoun;
  /** The note's Gender field (m, f or n), for a pattern whose words agree with the slot's (`FramePattern.genders`). */
  gender?: Gender;
  /** A verb that takes an object, from its note's `trans` tag: frames say it with "it" (`FramePattern.withObject`). */
  transitive?: boolean;
  /** A Polish or Russian verb's aspect, from its note's tags, for a pattern that takes only one (`FramePattern.aspect`). */
  aspect?: Aspect;
  /** For a word that changes with the sentence (a Japanese verb): its forms the patterns ask for, by the label the note's Forms field gives, each with its reading. */
  forms?: Record<string, { text: string; roman?: string }>;
  /** A Thai noun's classifier, the first its Classifier field gives (`thaiCountingWords`), for a pattern that counts it (`FramePattern.counted`). */
  classifier?: { text: string; roman?: string };
  /** The sentences the learner said the word is odd in, by id (`oddFrames`): it isn't offered there again. */
  odd?: readonly string[];
}

/** A frame in a drill: which frame, and the word in its slot. */
export interface FrameQuestion { frame: string; filler: FrameFiller }

/** The forms with no person of their own: a participle or gerund after a fixed helper verb ("He _", "Ich habe _", "Estoy _"). */
const HELPER_FORMS: readonly string[] = [PERFECT_FORM, 'progressive · gerund'];

/**
 * Whether a verb is reflexive in a language whose pronoun goes with the helper verb (se souvenir, s'habituer, sich
 * erholen, desplomarse): its participle alone would make "Il a souvenu" for "Il s'est souvenu" and "Ich habe erholt"
 * for "Ich habe mich erholt". Norwegian's seg stays with the participle (har skyndet seg), so it isn't one of these.
 */
export const reflexiveVerb = (text: string): boolean => /^(?:se |s'|sich )|^\S*[aeií]rse(?: |$)/.test(text);

/** The words of `fillers` that fit a slot taking `slot`: of its kind, not one the learner said is odd there, with the form it asks for (or the classifier it counts with), not one the pattern skips or leaves out of its `only`, not a name where it takes none, not a reflexive verb after a helper verb, not a verb that takes an object where the pattern has no sentence for one (unless the language leaves it out, it is already in the sentence, or it is the speaker or the "what" being asked), not a reflexive verb that takes one too (Spanish probarse, whose "it" goes after its own pronoun with an accent: probármelo), not a time that needs "last" where the pattern can't say it, and with a gender the pattern has a sentence for when its words agree. A noun also needs its `en::` tag, to read as English there (`slotEnglish`), and to make sense there (`oddTogether`). A pattern with `names` takes those and none of `fillers`, so a caller asking which of the words given fit skips it. With `enough`, it stops once it has that many, for a caller that asks only whether there are. */
export function fillersFor(fillers: readonly FrameFiller[], saying: FillerSlot, enough = Infinity): FrameFiller[] {
  const { names } = saying.pattern;
  if (names) return names.map((n): FrameFiller => ({ id: `name:${n.text}`, text: n.text, ...(n.roman ? { roman: n.roman } : {}), meaning: n.english ?? n.text, categories: ['person'], noun: n.noun ?? 'name' }));
  const fit: FrameFiller[] = [];
  for (const f of fillers) {
    if (fit.length >= enough) break;
    if (fitsSlot(f, saying)) fit.push(f);
  }
  return fit;
}

type FillerSlot = Pick<FrameSaying, 'frame' | 'slot' | 'form' | 'english' | 'inflect'> & Partial<Pick<FrameSaying, 'verb' | 'singular' | 'dropsObject' | 'leftOut'>> & { pattern: Pick<FramePattern, 'only' | 'skip' | 'genders' | 'aspect' | 'counted' | 'withObject' | 'names' | 'commonNouns' | 'inanimate' | 'nouns' | 'last' | 'impersonal'> };

const fitsSlot = (f: FrameFiller, saying: FillerSlot): boolean =>
  f.categories.some((c) => saying.slot.includes(c)) && !f.odd?.includes(saying.frame.id) && (!saying.form || !!f.forms?.[saying.form]) && !saying.pattern.skip?.includes(f.text) && !saying.leftOut?.includes(f.text) && (saying.pattern.only?.includes(f.text) ?? true)
    && !(saying.pattern.commonNouns && f.noun === 'name')
    && !(saying.pattern.inanimate && isAnimal(firstSense(f.meaning)))
    && (!saying.pattern.nouns || (!!f.noun && saying.pattern.nouns.includes(f.noun)))
    && !(f.transitive && saying.verb && !saying.pattern.withObject && !saying.dropsObject && !OWN_OBJECT.test(saying.english) && !objectElsewhere(saying.english))
    && !(f.transitive && saying.verb && !!saying.pattern.withObject && reflexiveVerb(f.text))
    && (!!saying.pattern.last || !addsLast(saying.english, f.noun))
    && (!saying.pattern.counted || !!f.classifier)
    && (!saying.pattern.aspect || f.aspect === saying.pattern.aspect)
    && !(((saying.form && HELPER_FORMS.includes(saying.form)) || saying.pattern.impersonal === 'none') && reflexiveVerb(f.text))
    && (!saying.pattern.genders || (!!f.gender && !!saying.pattern.genders[f.gender]))
    // Last, since they read the word's English, which is most of the work.
    && sayableInEnglish(f, saying) && !oddTogether(f, saying);

/** How many words a frame needs before its card is released. */
export const MIN_FILLERS = 5;

/**
 * How few a released card may fall to before it is held back again, and the fewest a drill runs with: a round of
 * three questions without repeating a word. Below release and above this, a card already running stays running, so
 * one word lapsing (its next review comes sooner for a while) does not flip a card the learner is drilling off and on.
 */
export const KEEP_FILLERS = 3;

/** The first meaning of a note's Meaning field ("bank; to bank" is "bank"), for the English sentence. */
export function firstSense(meaning: string): string {
  // A numbered list ("1. to shop 2. to act.") is its first item: without this the "1." is taken for the verb and the
  // English prompt reads "I 1.ed to shop 2. to act."
  const numbered = meaning.trim().match(/^\d+[.)]\s+(.*?)(?=\s+\d+[.)]\s|$)/s);
  const text = numbered ? numbered[1].replace(/[.]+$/, '') : meaning;
  // Split only outside parentheses, so "bank (the kind, financial)" stays whole, and leave off a leading "(finance)".
  let depth = 0;
  let end = text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(') depth++;
    else if (c === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && (c === ';' || c === ',' || c === '/')) { end = i; break; }
  }
  const first = text.slice(0, end).replace(/^\([^)]*\)\s*/, '').trim();
  return first || text.trim();
}

/**
 * A note in parentheses about the word itself: how common it is, its register, its grammar ("to land (intransitive, with
 * sein)"). Unlike a hint about which sense is meant ("to spend (money)"), no sentence says it.
 */
const WORD_NOTE = /\s*\((?=[^()]*\b(?:common|rare|formal|informal|casual|colloquial|polite|literary|slang|dated|transitive|intransitive|reflexive)\b)[^()]*\)/gi;

/** The first sense as an English sentence words it, without its notes about the word. */
function sentenceSense(meaning: string): string {
  const sense = firstSense(meaning);
  return sense.replace(WORD_NOTE, '').trim() || sense;
}

/** The small words a meaning may put in parentheses after a verb ("to hang (up)"), which are part of the verb in a sentence. */
const GLOSS_PARTICLES = /^(?:up|down|out|off|on|in|over|away|back|around|about|along|apart|through|together)$/i;

/** The particles of a phrasal verb that go after its object when it is "it": "pick it up", never "pick up it". */
const PHRASAL_PARTICLES = /^(?:up|down|out|off|on|over|away|back|apart|together)$/i;

/**
 * A meaning's own word for a person as the object, outside a longer parenthesis: "take (someone) along", "give someone
 * a ride". "someone's" and "someone/something" aren't one.
 */
const NAMED_PERSON = /\((?:someone|somebody|a person)\)|\b(?:someone|somebody)\b(?![^()]*\))(?!['’/])/i;

/** A trailing hint that the object is a person: "bring (a person)". */
const PERSON_GLOSS = /^(?:a person|someone|somebody)$/i;

/** The same for a thing as the object, which is "it" in a sentence: "lift something" and "lower (something)" are "lift it" and "lower it". */
const NAMED_THING = /\s*\((?:something|a thing)\)|\s+something\b(?![^()]*\))(?!['’/])/i;

/** Whether a verb's meaning says its object is a person, so the sentence says "him", not "it". */
const personObject = (sense: string): boolean => NAMED_PERSON.test(sense) || PERSON_GLOSS.test(sense.match(/\(([^()]+)\)$/)?.[1].trim() ?? '');

/**
 * The word for "it" a `withObject` sentence has, and the one for "him" that takes its place when the object is a person,
 * in the languages where the two differ (French "le" and Spanish "lo" are both).
 */
export const PERSON_PRONOUNS: Partial<Record<Language, { it: string; him: string }>> = { de: { it: 'es', him: 'ihn' }, pl: { it: 'to', him: 'go' }, nb: { it: 'det', him: 'ham' }, ru: { it: 'это', him: 'его' }, el: { it: 'το', him: 'τον' } };

/** A `withObject` sentence with the pronoun for the verb's object: a person's, when its meaning says it is one. */
function objectSentence<T extends { text: string }>(language: Language, said: T, filler: FrameFiller): T {
  const words = PERSON_PRONOUNS[language];
  if (!words || !personObject(firstSense(filler.meaning))) return said;
  // By the word alone, so a comma or a ! after it stays (Russian "Не _ это!"), and with its capital where it opens the sentence (Greek "Το _").
  const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1);
  return { ...said, text: said.text.split(/([^\p{L}]+)/u).map((w) => (w === words.it ? words.him : w === capital(words.it) ? capital(words.him) : w)).join('') };
}

/** A verb phrase with its object, "it" unless given: "pick up" is "pick it up", "delete" is "delete it". */
function withObject(sense: string, object = 'it'): string {
  const words = sense.trim().split(/\s+/);
  const last = words[words.length - 1];
  if (words.length < 2 || !(PHRASAL_PARTICLES.test(last) || PHRASAL_VERBS.test(sense.trim()))) return `${sense} ${object}`;
  return [...words.slice(0, -1), object, last].join(' ');
}

/**
 * A verb's meaning in a sentence, with its object when it takes one. A trailing parenthetical is part of the verb when
 * it is a particle ("hang (up)" is "hang up", with an object "hang it up"), and otherwise a hint about which sense is
 * meant, which stays in parentheses after the object ("spend it (money)") so it never splits the verb from its object.
 * A meaning that says the object is a person gets "him", not "it": "bring (a person)" is "bring him".
 */
function withGloss(sense: string, object: boolean | undefined): string {
  const m = sense.match(/^(.*?\S)\s*\(([^()]+)\)$/);
  if (object) {
    if (m && PERSON_GLOSS.test(m[2].trim())) return withObject(m[1], 'him');
    if (NAMED_PERSON.test(sense)) return sense.replace(NAMED_PERSON, 'him');
    const thing = sense.match(NAMED_THING);
    // At the end it goes where "it" does ("pick up something" is "pick it up"), and before the rest it stays put ("put it on").
    if (thing) return sense.endsWith(thing[0]) ? withObject(sense.slice(0, -thing[0].length)) : sense.replace(NAMED_THING, ' it');
  }
  if (!m) return object ? withObject(sense) : sense;
  const [, verb, gloss] = m;
  if (GLOSS_PARTICLES.test(gloss.trim())) return object ? `${verb} it ${gloss.trim()}` : `${verb} ${gloss.trim()}`;
  return object ? `${verb} it (${gloss})` : sense;
}

/**
 * A verb's meaning as a frame that takes a bare verb says it, with its object when it takes one ("I'm going to delete
 * it."). A preposition is left off the end where nothing follows it ("to wait for" is "wait"), and keeps its object
 * where one does ("look for it").
 */
export function verbInSentence(sense: string, object: boolean | undefined): string {
  const bare = bareVerbPhrase(sense);
  const whole = sense.replace(/^to\s+(?=\S)/, '');
  // "put something on" has its object where it goes, so its last word isn't a preposition left hanging.
  if (object && NAMED_THING.test(whole)) return withGloss(whole, object);
  return object && bare !== whole ? `${whole} it` : withGloss(bare, object);
}

/** Whose something is, by who the sentence is about, for `doersOwn`. */
const POSSESSIVE: Readonly<Record<string, string>> = { i: 'my', me: 'my', he: 'his', him: 'his', she: 'her', her: 'her', we: 'our', us: 'our', "let's": 'our', they: 'their', them: 'their' };

/** A verb's phrase with its "your" said of whoever does it, the last person named before the slot: "to brush your teeth" is "I'll brush my teeth." and "Can you brush your teeth?" */
function doersOwn(phrase: string, template: string): string {
  const who = [...template.split('{}')[0].toLowerCase().matchAll(/\b(?:let's|i|me|you|he|him|she|her|we|us|they|them)\b/g)].pop()?.[0];
  return phrase.replace(/\byour\b/g, (who && POSSESSIVE[who]) || 'your');
}

/** The kinds of word that are nouns, unless the meaning says a verb ("to swim"). */
const NOUN_CATEGORIES: readonly FrameCategory[] = ['place', 'thing', 'food', 'activity', 'person', 'time'];

const verbMeaning = (sense: string): boolean => /^to\s/.test(sense);

/** Whether a word is a noun no frame can use for want of an `en::` tag. */
export const lacksEnglishNoun = (f: FrameFiller): boolean => !f.noun && !verbMeaning(firstSense(f.meaning)) && f.categories.some((c) => NOUN_CATEGORIES.includes(c));

type SlotSaying = Pick<FrameSaying, 'slot' | 'inflect' | 'english' | 'form'> & Partial<Pick<FrameSaying, 'verb' | 'singular'>>;

/**
 * What goes in place of the template's slot, and of the article before it, for a filler: undefined when it can't be
 * said there in English. A noun is worded by `nounPhrase` from its `en::` tag. The note's own `eng::` phrase replaces
 * the article and the word, but doesn't stand in for the tag.
 */
function slotEnglish(f: FrameFiller, saying: SlotSaying): { slot: RegExp; text: string } | undefined {
  const template = saying.english;
  // A function, not the text: a meaning with "$&" in it is not a replacement pattern.
  const shape = (phrase: string) => inFormOf(phrase, saying.inflect);
  const sense = sentenceSense(f.meaning);
  const matched = f.categories.filter((c) => saying.slot.includes(c));
  const verbal = verbMeaning(sense);
  // A verb's slot takes only a verb: "Have fun movie!", "I've louded." A note tagged as an action may still say its English as one with `eng::`.
  if (!verbal && saying.verb && (!f.english || matched.every((c) => NOUN_CATEGORIES.includes(c)))) return undefined;
  if (!verbal && !saying.verb && matched.some((c) => NOUN_CATEGORIES.includes(c))) {
    if (!f.noun) return undefined;
    // A case form names its number ("accusative · singular") and an article shows it (Spanish el), and the English has to ask for the same one.
    const number: NounNumber = saying.inflect === 'plural' ? 'many' : saying.singular ? 'one' : 'either';
    // A gloss may carry its own article ("a table"), which the sentence's replaces.
    const noun = bareSense(sense).replace(/^(?:a|an|the)\s+(?=\S)/i, '');
    // "Mangoes make me happy.", where the language's noun doesn't say how many: nobody means "the mango".
    if (/^\{\} makes\b/.test(template) && number === 'either' && !f.english && (f.noun === 'count' || f.noun === 'plural')) return { slot: /\{\} makes\b/, text: `${f.noun === 'count' ? pluralOf(noun) : noun} make` };
    const phrase = nounPhrase(template, noun, f.noun, matched.includes('person') || matched.includes('place'), number);
    if (phrase === undefined) return undefined;
    return f.english ? { slot: /(\b(?:a|the|any) )?\{\}/i, text: shape(f.english) } : { slot: /(\b(?:a|the|any) )?\{\}/i, text: phrase };
  }
  if (saying.verb && OWN_OBJECT.test(template)) {
    // "I'll open it for you.", from the note's own "open it" or from a verb tagged as taking an object. "Stop here" and "wait" have nothing for "it" to be.
    const phrase = f.english ?? (f.transitive ? verbInSentence(sense, true) : undefined);
    return phrase && /\bit\b/.test(phrase) ? { slot: /\{\} it\b/, text: shape(phrase) } : undefined;
  }
  // The speaker is who it's done to, or "what" is what it's done to, so the verb has no other object: "I got pushed.", from "push it" too.
  if (saying.verb && objectElsewhere(template)) return { slot: /\{\}/, text: shape(bareSense(sense).replace(/^to\s+(?=\S)/, '')) };
  if (f.english) return { slot: ENGLISH_SLOT, text: shape(f.english) };
  // "To be on one's phone" needs a person only an `eng::` phrase can give.
  if (/\bone's\b|\boneself\b/.test(sense)) return undefined;
  // A verb asked in a frame that takes a bare verb reads without its "to" ("Can you wait for me?") and without a
  // preposition left hanging ("to wait for"). Other frames keep it ("I like to swim.").
  const bare = saying.verb ? doersOwn(verbInSentence(sense, f.transitive), template) : afterPreposition(template, verbal ? sense : bareSense(sense));
  // As what the sentence is about, a verb is "Listening to music makes me happy.", not "To listen to music ...".
  if (verbal && !saying.verb && !saying.inflect && template.startsWith('{}')) return { slot: /\{\}/, text: inFormOf(bare.replace(/^to\s+/, ''), 'gerund') };
  return { slot: /\{\}/, text: shape(bare) };
}

/** A noun's or an adjective's sense without its notes in parentheses ("teacher (male)", "grape(s)"), which no sentence says. */
const bareSense = (sense: string): string => sense.replace(/\s*\([^()]*\)/g, '').trim() || sense;

const sayableInEnglish = (f: FrameFiller, saying: SlotSaying): boolean => slotEnglish(f, saying) !== undefined;

/** Whether the word is of the slot's kind and still makes nonsense of the sentence ("How much is the sun?", oddPairs.ts). */
function oddTogether(f: FrameFiller, saying: SlotSaying): boolean {
  const sense = firstSense(f.meaning);
  if (verbMeaning(sense)) return !!saying.verb && oddVerb(saying.english, sense, { it: f.english ? /\bit\b/.test(f.english) : !!f.transitive, phrase: f.english });
  const matched = f.categories.filter((c) => saying.slot.includes(c));
  if (matched.includes('quality') && oddQuality(saying.english, sense, saying.inflect === 'comparative' || saying.inflect === 'superlative')) return true;
  if (!matched.some((c) => NOUN_CATEGORIES.includes(c))) return false;
  // Where the language's noun doesn't say how many (Thai, Japanese), the English may still say several: "I like suns."
  const several = saying.inflect === 'plural' || (f.noun === 'count' && !!slotEnglish(f, saying)?.text.endsWith(pluralOf(bareSense(sense))));
  return oddNoun(saying.english, sense, { kinds: matched, name: f.noun === 'name', several });
}

/** A verb whose last word is part of it, not a preposition waiting for something: "check in" is not "check". */
const PHRASAL_VERBS = /^(?:(?:check|log|sign|move|come|drop|fill|hand|go|give|stay|get|sleep|plug|turn|put|let|bring) in|(?:turn|put|try|switch|hold|carry|keep|get|log|move|go|come) on)$/;

function bareVerbPhrase(sense: string): string {
  const verb = sense.replace(/^to\s+(?=\S)/, '');
  return PHRASAL_VERBS.test(verb) ? verb : verb.replace(/\s+(for|to|at|with|on|in|of)$/, '');
}

/**
 * The English prompt for a filler (`slotEnglish`), else the meaning as it is, for a question kept from before its note
 * could no longer be said there.
 */
function englishFor(f: FrameFiller, saying: SlotSaying): string {
  const said = slotEnglish(f, saying) ?? { slot: ENGLISH_SLOT, text: sentenceSense(f.meaning) };
  const out = saying.english.replace(said.slot, () => said.text);
  // A frame that opens with its word ("{} is my favorite.") starts the sentence with a capital.
  return out.charAt(0).toUpperCase() + out.slice(1);
}

/** A question for `frameId`: a word that fits its slot, never `previous` again. Undefined when no word fits. */
export function drawFrameQuestion(language: Language, frameId: string, fillers: readonly FrameFiller[], previous?: FrameQuestion, random: () => number = Math.random): FrameQuestion | undefined {
  const saying = frameSaying(language, frameId);
  if (!saying) return undefined;
  const fit = fillersFor(fillers, saying);
  if (!fit.length) return undefined;
  const last = previous?.frame === frameId ? fit.findIndex((f) => f.id === previous.filler.id) : -1;
  return { frame: frameId, filler: fit[pickOther(fit.length, last >= 0 ? last : undefined, random)] };
}

/** A question's key, so one isn't asked twice in a row. */
export const frameQuestionKey = (q: FrameQuestion): string => `${q.frame}:${q.filler.id}`;

/** What the screen shows of a frame question: the English, and the answer in three parts so the slot can be marked. */
export interface FrameView {
  english: string;
  /** The answer: the fixed words before the slot, the slot's word, and the fixed words after (with the polite ending). */
  before: string;
  slot: string;
  after: string;
  /** The same romanized, for a language not written in Latin letters. */
  roman?: { before: string; slot: string; after: string };
  /** The whole answer, for speaking and for comparing what was said. */
  text: string;
  /** The other ways to say it (`FramePattern.also`), each a whole sentence with the slot's word in it. */
  also: Phrase[];
  /** The slot's verb as the note's headword (its infinitive), when the slot shows a conjugated form of it (ramassera, ramasser). */
  infinitive?: string;
  /** A Russian or Polish verb's aspect, shown with the English, which mostly reads the same for either ("They finished."). */
  aspect?: Aspect;
}

const cut = (pattern: string): [string, string] => {
  const i = pattern.indexOf(GAP);
  return i < 0 ? [pattern, ''] : [pattern.slice(0, i), pattern.slice(i + GAP.length)];
};

/**
 * The slot's word as a Thai pattern says it: twice (`doubled`, ช้าๆ), or counted with its classifier (`counted`,
 * กาแฟสองแก้ว). Romanized, the classifier with no romanization of its own (`THAI_COUNTING_WORDS` doesn't have it) shows as written.
 */
function thaiSlot(word: string, pattern: FramePattern, filler: FrameFiller, roman: boolean): string {
  if (pattern.doubled) return roman ? `${word} ${word}` : `${word}ๆ`;
  const c = pattern.counted && filler.classifier;
  if (!pattern.counted || !c) return word;
  // A noun that is its own classifier (คน) is said once: สองคน, not คนสองคน; คนนี้, not คนคนนี้.
  const self = filler.text === c.text;
  const counted = pattern.counted;
  const pair = (said: string, classifier: string) => (counted.last ? [classifier, said] : [said, classifier]);
  if (roman) return [...(self ? [] : [word]), ...pair(counted.roman, c.roman ?? c.text)].join(' ');
  return `${self ? '' : word}${pair(counted.text, c.text).join('')}`;
}

/**
 * The gender a sentence's words agree with. A feminine Norwegian noun said with the ending -en takes the masculine words
 * (boken min, jakken min), and one said with -a the feminine ones (jenta mi).
 */
const agreesAs = (language: Language, gender: Gender, form: string | undefined): Gender => (language === 'nb' && gender === 'f' && form?.endsWith('en') ? 'm' : gender);

/** What the learner sees for `q` in `language`, with the polite ending they chose (`particle`, ครับ unless they chose otherwise) after the sentence. */
export function frameView(language: Language, q: FrameQuestion, particle: Particle = 'khrap'): FrameView | undefined {
  const saying = frameSaying(language, q.frame);
  if (!saying) return undefined;
  const said = sentenceOf(language, saying, q, particle);
  return {
    english: englishFor(q.filler, saying),
    ...said,
    also: distinct([{ text: said.text }, ...alsoSaid(language, saying, q, particle)]).slice(1),
    aspect: saying.verb && ASPECT_LANGUAGES.includes(language) ? q.filler.aspect : undefined,
  };
}

/** The other ways to say `q` (`FramePattern.also`), leaving out one that can't take the word (`fitsSlot`): a verb without the form it asks for, or whose object it has no pronoun for. */
function alsoSaid(language: Language, saying: FrameSaying, q: FrameQuestion, particle: Particle): Phrase[] {
  return (saying.pattern.also ?? []).flatMap(({ note, form, ...own }) => {
    const { counted, doubled, names, impersonal, aspect } = saying.pattern;
    const other: FrameSaying = {
      ...saying,
      pattern: { counted, doubled, names, impersonal, aspect, ...own },
      form: form === undefined ? saying.form : form ?? undefined,
      kind: own.kind ?? saying.kind,
    };
    if (!names && !fitsSlot(q.filler, other)) return [];
    const { text, roman } = sentenceOf(language, other, q, particle);
    return [{ text, ...(roman ? { roman: joinedRoman(roman) } : {}), ...(note ? { note } : {}) }];
  });
}

/** A sentence's romanization on one line. */
export const joinedRoman = (roman: NonNullable<FrameView['roman']>): string => `${roman.before}${roman.slot}${roman.after}`.replace(/\s+/g, ' ').trim();

/** `q`'s sentence as `saying` says it: the pattern's own, or another way to say it (`alsoSaid`). */
function sentenceOf(language: Language, saying: FrameSaying, q: FrameQuestion, particle: Particle): Pick<FrameView, 'before' | 'slot' | 'after' | 'roman' | 'text' | 'infinitive'> {
  const ending = ENDINGS[language]?.[particle][saying.kind];
  // A pattern that asks for a form of the word (te-form) shows that form; `fillersFor` only offers words that have it.
  const form = (saying.form && q.filler.forms?.[saying.form]) || undefined;
  // A pattern whose words agree with the word: the sentence for its gender (`fillersFor` only offers a word with one).
  const gender = q.filler.gender && agreesAs(language, q.filler.gender, form?.text);
  const agreed = saying.pattern.genders && gender ? saying.pattern.genders[gender] : undefined;
  // A verb that takes an object: the sentence with its pronoun (`fillersFor` only offers it a pattern that has one).
  const objected = q.filler.transitive && saying.verb && saying.pattern.withObject ? objectSentence(language, saying.pattern.withObject, q.filler) : undefined;
  // A time the English calls "last": the sentence that says it too.
  const last = addsLast(saying.english, q.filler.noun) ? saying.pattern.last : undefined;
  const said = agreed ?? objected ?? last ?? saying.pattern;
  const [patternBefore, after] = cut(said.text);
  const full = `${after}${ending?.text ?? ''}`;
  // The sentence has the article where it needs one, so an Entry written with its own ("el agua", "la casa") goes in without it. A pattern's own word (`names`) is whole as it is: French "en Italie" starts with Norwegian's en.
  const bare = (agreed || q.filler.noun) && !form && !saying.pattern.names ? leadingArticle(q.filler.text) : null;
  const word = form ?? (bare ? { text: bare.rest.trim(), roman: q.filler.roman?.replace(/^\S+\s+/, '') } : saying.verb && !saying.pattern.impersonal ? { ...q.filler, text: reflexiveFor(language, q.filler.text, saying.english) } : q.filler);
  const thai = (text: string) => (said === saying.pattern ? thaiSlot(text, saying.pattern, q.filler, false) : text);
  const spelled = wordAsSaid(language, patternBefore, word.text, after);
  const plain = { before: beforeWord(language, patternBefore, spelled), slot: thai(spelled), after: full };
  const finite = !!form && !HELPER_FORMS.includes(saying.form!);
  const { before, slot: placed, after: rest } = language === 'de' && saying.verb
    ? germanOrder(plain, { infinitive: q.filler.text, finite, ich: q.filler.forms?.['present · ich']?.text })
    : language === 'nb' && saying.verb ? norwegianOrder(plain, finite)
    : language === 'pl' && saying.verb ? polishOrder(plain) : plain;
  // A sentence that opens with the slot's word starts with a capital, where the script has them ("Comeré.", "¿Nadas mucho?"). The romanized line is how it sounds, and stays as it is.
  const lead = (text: string) => (/[^¿¡]/.test(before) ? text : text.charAt(0).toLocaleUpperCase() + text.slice(1));
  // A form with no romanization of its own (a Greek or a Russian verb's: the note romanizes only the headword) has no
  // romanized line: the headword's would be the wrong word, and the form as written is not a romanization.
  const roman = said.roman === undefined || (form && !form.roman) ? undefined : (() => {
    const [rb, ra] = cut(said.roman);
    // A word with no transliteration shows as written, so the line is not left with a hole in it. Greek's τη has lost its n here too.
    return { before: before.length < patternBefore.length ? rb.replace(/n $/, ' ') : rb, slot: thaiSlot(word.roman ?? word.text, saying.pattern, q.filler, true), after: `${ra}${ending ? ` ${ending.roman}` : ''}` };
  })();
  const slot = lead(placed);
  return {
    before, slot, after: rest, roman,
    text: `${before}${slot}${rest}`,
    infinitive: saying.verb && form && form.text !== q.filler.text ? q.filler.text : undefined,
  };
}
