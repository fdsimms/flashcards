import type { Language } from '../reader/api';
import { isInDeck, isTierDeck } from '../core/deckTree';
import { studyDayKey } from '../core/day';
import { weakForms, type PracticeRecord } from '../core/forms';
import { atOnce } from '../core/slices';
import { SKILL_LEARNED_TAG, SKILL_TAG, SKILL_UNCHECKED_TAG, setAsideOf } from '../core/skillTag';
import { takesCardOf } from './takesCards';
import type { Card, Note, ReviewLogEntry } from '../core/types';
import { drillFront, drillBack, drillOfTags, esc, GROUP_TITLES, isFormStep, type DrillStep, type SkillGroup } from './skills';
import { CASE_LADDERS } from './caseCards';
import { askedForms, TENSE_LADDERS, VERB_QUESTIONS, verbQuestions, type TenseQuestion, type TenseVerb } from './tenseCards';

export { VERB_QUESTIONS };

/**
 * Verb cards: a skill card of its own for a verb whose irregular forms need practice of their own (tener, gehen,
 * być), spaced like a word and with no weekly cap. Each showing asks `VERB_QUESTIONS` of its irregular forms, typed: the
 * ones missed first, then the ones never asked. A verb gets one up front when it's in a deck's first frequency tier,
 * has irregular forms and its word card has settled; any other verb gets one after a miss on an irregular form. A
 * miss on a regular form counts against the tense card only. New ones come at most `VERB_CARDS_A_DAY` a day per
 * language, inside the deck's own new card limit, and a verb card is set aside (`SKILL_LEARNED_TAG`) once every form
 * it asks has been right at least once and the card has been answered right three times running, each three weeks
 * or more after the one before. Nothing here rates: the learner's tap does.
 *
 * Noun cards are the same thing for a Polish, Russian or Greek noun (dzień, мать, πόλη): its irregular forms (marked the
 * same way) in the cases its language's case cards have reached (caseCards.ts), switched on and off by Cases. A noun gets
 * one only after a miss on an irregular form, never up front, and at most `VERB_CARDS_A_DAY` new ones a day of its own.
 */

/** A verb card or a noun card. */
export type WordCardKind = 'verb' | 'noun';

export const VERB_CARDS_A_DAY = 2;
/** The answers in a row, each at least `LEARNED_GAP_DAYS` after the one before, that set a verb card aside. */
export const LEARNED_RUN = 3;
export const LEARNED_GAP_DAYS = 21;

/** A verb card's tag: which note's verb it asks (`skill::verb::<note id>`), beside `skill` and its language. */
export const VERB_CARD_TAG = `${SKILL_TAG}::verb::`;

/** A noun card's tag (`skill::noun::<note id>`). */
export const NOUN_CARD_TAG = `${SKILL_TAG}::noun::`;

/** What Anki on the computer shows, where there's no drill. */
export const wordSelfCheck = (kind: WordCardKind): string =>
  `Say ${VERB_QUESTIONS} irregular ${kind === 'verb' ? 'forms' : 'case forms'} of this ${kind} aloud, then check each against its word card.`;

/** The same, naming the forms (`labels`: "present yo"), so a card read without the drill says which to say. */
const namedSelfCheck = (kind: WordCardKind, labels: readonly string[]): string =>
  labels.length ? `Say these irregular forms aloud: ${labels.join(', ')}. Then check each against its word card.` : wordSelfCheck(kind);

/**
 * What tells a verb card from a noun card: its tag, the ladder whose groups it asks (a verb's tenses, a noun's cases), the
 * skill group that switches it on and whose cards say how far the ladder has got, the drill group it runs as, and whether a
 * first-tier word gets one before any miss.
 */
export const WORD_CARDS: Record<WordCardKind, { tag: string; ladders: Partial<Record<Language, readonly string[]>>; group: SkillGroup; drill: 'verbs' | 'nouns'; upFront: boolean }> = {
  verb: { tag: VERB_CARD_TAG, ladders: TENSE_LADDERS, group: 'tenses', drill: 'verbs', upFront: true },
  noun: { tag: NOUN_CARD_TAG, ladders: CASE_LADDERS, group: 'declension', drill: 'nouns', upFront: false },
};
const KINDS = Object.keys(WORD_CARDS) as WordCardKind[];

/** The word a skill note's tags make it a verb or noun card for, with its language; undefined for any other note. */
export function verbCardOf(tags: readonly string[]): { wordNoteId: string; language: Language; kind: WordCardKind } | undefined {
  if (!tags.includes(SKILL_TAG)) return undefined;
  const language = tags.find((t) => t.startsWith(`${SKILL_TAG}::lang::`))?.slice(`${SKILL_TAG}::lang::`.length) as Language | undefined;
  for (const kind of KINDS) {
    const { tag, ladders } = WORD_CARDS[kind];
    const wordNoteId = tags.find((t) => t.startsWith(tag))?.slice(tag.length);
    if (wordNoteId && language && ladders[language]) return { wordNoteId, language, kind };
  }
  return undefined;
}

/** The drill step a verb or noun card runs as: one of its own, named for the word, which Review builds when the card comes up. */
export const verbStep = (wordNoteId: string, entry: string, kind: WordCardKind = 'verb'): DrillStep => ({ id: `${kind}-${wordNoteId}`, group: WORD_CARDS[kind].drill, title: entry, selfCheck: wordSelfCheck(kind) });

/** The first of a word's irregular forms the drill's first round asks, named; a bare note id has none to name. */
const firstForms = (language: Language, verb: Pick<TenseVerb, 'noteId' | 'entry'> | TenseVerb, kind: WordCardKind): string[] =>
  'forms' in verb ? irregularQuestions(language, verb, verbCardTenses(language, new Set(), kind)).slice(0, VERB_QUESTIONS).map((q) => `${q.tense} ${q.person}`) : [];

/** The self-check lines verb and noun cards were written with before they named their forms. */
const OLD_SELF_CHECKS = [
  'Say the forms of it you missed lately, or three you rarely use, then check them.',
  `Say ${VERB_QUESTIONS} irregular forms of this verb aloud, the ones you got wrong first, then check each against its word card.`,
  `Say ${VERB_QUESTIONS} irregular case forms of this noun aloud, the ones you got wrong first, then check each against its word card.`,
].map((t) => `<div>${esc(t)}</div>`);

/**
 * `front` with the old self-check line replaced by the current one (naming `verb`'s forms when it's among the learner's
 * settled words), or undefined when the card doesn't end in an old line, so a card the learner edited is left alone.
 */
export function refreshedFront(front: string, language: Language, verb: TenseVerb | undefined, kind: WordCardKind): string | undefined {
  const old = OLD_SELF_CHECKS.find((o) => front.endsWith(o));
  if (!old) return undefined;
  return `${front.slice(0, -old.length)}<div>${esc(namedSelfCheck(kind, verb ? firstForms(language, verb, kind) : []))}</div>`;
}

/** A verb or noun card's note, as it's added to the deck's Skills subdeck: suspended, and released a couple a day (`verbReleases`). */
export function verbCardDraft(language: Language, languageName: string, verb: Pick<TenseVerb, 'noteId' | 'entry'> | TenseVerb, kind: WordCardKind = 'verb'): { fields: { Front: string; Back: string }; tags: string[]; suspended: true } {
  const labels = firstForms(language, verb, kind);
  return {
    fields: { Front: drillFront(languageName, GROUP_TITLES[WORD_CARDS[kind].drill], verb.entry, namedSelfCheck(kind, labels)), Back: drillBack('') },
    tags: [SKILL_TAG, `${WORD_CARDS[kind].tag}${verb.noteId}`, `${SKILL_TAG}::lang::${language}`],
    suspended: true,
  };
}

/** `items` in a random order (Fisher-Yates). */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** A verb's irregular forms in `tenses`, as tense questions (a perfect asked whole). */
export const irregularQuestions = (language: Language, verb: TenseVerb, tenses: readonly string[]): TenseQuestion[] =>
  tenses.flatMap((t) => verbQuestions(language, verb, t)).filter((q) => q.irregular);

/**
 * The questions a verb card asks: `count` of the verb's irregular forms in `tenses` (the ones its language's tense cards
 * have started, and always the first), the ones still owed after a miss first (`weakForms`), then the ones never asked,
 * then the ones asked longest ago.
 */
export function verbCardQuestions(
  language: Language, verb: TenseVerb, tenses: readonly string[], history: readonly PracticeRecord[], dayStartsAtHour: number,
  random: () => number = Math.random, count = VERB_QUESTIONS,
): TenseQuestion[] {
  const own = history.filter((r) => r.noteId === verb.noteId);
  const owed = weakForms(own, dayStartsAtHour);
  const lastAsked = new Map<string, string>();
  for (const r of own) if ((lastAsked.get(r.key) ?? '') < r.practicedAt) lastAsked.set(r.key, r.practicedAt);
  return shuffled(irregularQuestions(language, verb, tenses), random)
    .map((q) => ({ q, owed: owed.get(q.key) ?? 0, last: lastAsked.get(q.key) ?? '' }))
    .sort((a, b) => b.owed - a.owed || a.last.localeCompare(b.last))
    .slice(0, count)
    .map(({ q }) => q);
}

/** The tenses whose tense cards are running in `deck` (released, not set aside), by tense; or for `noun`, the cases whose case cards are. */
export function runningTenses(notes: Iterable<Note>, cards: Iterable<Pick<Card, 'noteId' | 'suspended' | 'retired'>>, deck: string, kind: WordCardKind = 'verb'): Set<string> {
  const live = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired) live.add(c.noteId);
  const out = new Set<string>();
  for (const n of notes) {
    const drill = live.has(n.id) && isInDeck(n.deck, deck) ? drillOfTags(n.tags) : undefined;
    if (drill && isFormStep(drill.step) && drill.step.group === WORD_CARDS[kind].group && !setAsideOf(n.tags)) out.add(drill.step.tense);
  }
  return out;
}

/** The tenses a verb card asks in a deck: its language's first, and every one whose tense card is running there (for a noun card, the cases). */
export function verbCardTenses(language: Language, running: ReadonlySet<string>, kind: WordCardKind = 'verb'): string[] {
  const ladder = WORD_CARDS[kind].ladders[language] ?? [];
  return ladder.filter((t, i) => i === 0 || running.has(t));
}

// ==== Which verbs get one ====

/**
 * The verbs to add a verb card for, in order: ones with an irregular form missed in practice (latest miss first), then
 * the first tier's verbs with irregular forms, each among `verbs` (the learner's settled verbs, `tenseVerbs`) and not in
 * `have` (verbs with a card already, set aside or not). `tierOf` says whether a verb note is in a deck's first tier.
 */
export function verbCardsWanted(
  language: Language, verbs: readonly TenseVerb[], history: readonly PracticeRecord[], have: ReadonlySet<string>, inFirstTier: (noteId: string) => boolean,
  kind: WordCardKind = 'verb',
): TenseVerb[] {
  const tenses = WORD_CARDS[kind].ladders[language] ?? [];
  const candidates = verbs.filter((v) => !have.has(v.noteId) && tenses.some((t) => askedForms(v, t).some((f) => f.irregular)));
  const missedAt = new Map<string, string>();
  for (const r of history) {
    if (r.correct) continue;
    const v = candidates.find((c) => c.noteId === r.noteId);
    const form = v?.forms.find((f) => f.key === r.key);
    if (form?.irregular && (missedAt.get(r.noteId) ?? '') < r.practicedAt) missedAt.set(r.noteId, r.practicedAt);
  }
  const missed = candidates.filter((v) => missedAt.has(v.noteId)).sort((a, b) => missedAt.get(b.noteId)!.localeCompare(missedAt.get(a.noteId)!));
  // A noun gets one only after a miss.
  const tiered = WORD_CARDS[kind].upFront ? candidates.filter((v) => !missedAt.has(v.noteId) && inFirstTier(v.noteId)) : [];
  return [...missed, ...tiered];
}

/** Whether a note's deck is a first frequency tier ("Español::Tier 1"). */
export const isFirstTier = (deck: string): boolean => isTierDeck(deck) && deck.split('::').slice(1).includes('Tier 1');

// ==== Releasing them a couple a day ====

export interface VerbCardState {
  id: string;
  language: Language;
  /** Verb, noun and takes cards each have a day's allowance of their own. */
  kind?: WordCardKind | 'takes';
  suspended: boolean;
  /** Never answered (a new card). */
  fresh: boolean;
  /** First answered on the current study day: still in its learning steps, last answered today. */
  startedToday: boolean;
  setAside: boolean;
  paused: boolean;
  /** When the card was added (its note's id where that's a time), oldest released first. */
  order: number;
}

/** Whether a card was started on the study day of `now`: in its first learning steps (never graduated), last answered today. */
export function startedToday(card: Pick<Card, 'sched'>, now: Date, dayStartsAtHour: number): boolean {
  const { state, lastReview, lapses } = card.sched;
  return state === 1 && lapses === 0 && !!lastReview && studyDayKey(new Date(lastReview), dayStartsAtHour) === studyDayKey(now, dayStartsAtHour);
}

/**
 * The suspended verb cards to release, at most `VERB_CARDS_A_DAY` a language (and as many noun cards): a day's allowance
 * less the ones released and not yet answered, and the ones started today. Oldest first.
 */
export function verbReleases(cards: readonly VerbCardState[]): string[] {
  const out: string[] = [];
  const byLanguage = new Map<string, VerbCardState[]>();
  for (const c of cards) {
    const key = `${c.language}|${c.kind ?? 'verb'}`;
    byLanguage.set(key, [...(byLanguage.get(key) ?? []), c]);
  }
  for (const list of byLanguage.values()) {
    const used = list.filter((c) => !c.setAside && !c.paused && ((!c.suspended && c.fresh) || c.startedToday)).length;
    const waiting = list.filter((c) => c.suspended && c.fresh && !c.setAside && !c.paused).sort((a, b) => a.order - b.order);
    out.push(...waiting.slice(0, Math.max(0, VERB_CARDS_A_DAY - used)).map((c) => c.id));
  }
  return out;
}

// ==== Setting one aside ====

/**
 * Whether a verb card has done its job: every form it asks (`irregular` keys) has been right at least once in the
 * practice history, and the card's last `LEARNED_RUN` answers were Good or Easy, each `LEARNED_GAP_DAYS` or more after
 * the answer before it. `log` is the card's own review log, any order.
 */
export function verbLearned(irregular: readonly string[], history: readonly PracticeRecord[], log: readonly Pick<ReviewLogEntry, 'rating' | 'reviewedAt'>[]): boolean {
  if (!irregular.length) return false;
  const right = new Set(history.filter((r) => r.correct).map((r) => r.key));
  if (!irregular.every((k) => right.has(k))) return false;
  const sorted = [...log].sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt));
  if (sorted.length < LEARNED_RUN + 1) return false;
  const day = 24 * 60 * 60 * 1000;
  for (let i = sorted.length - LEARNED_RUN; i < sorted.length; i++) {
    const gap = (new Date(sorted[i].reviewedAt).getTime() - new Date(sorted[i - 1].reviewedAt).getTime()) / day;
    if (sorted[i].rating < 3 || gap < LEARNED_GAP_DAYS) return false;
  }
  return true;
}

/** Whether a skill note is set aside as learned. */
export const isLearned = (tags: readonly string[]): boolean => setAsideOf(tags) === 'learned';
export { SKILL_LEARNED_TAG };

// ==== One pass over a collection ====

export interface VerbCardPlan {
  /** Verb and noun cards to add, each into its language deck's Skills subdeck, suspended. */
  add: { skillsDeck: string; language: Language; verb: TenseVerb; kind: WordCardKind }[];
  /** Suspended verb cards to release (`verbReleases`). */
  release: string[];
  /** Verb card notes to set aside as learned, with their cards. */
  learned: { noteId: string; cardIds: string[] }[];
  /** Verb and noun cards whose Front still has an old self-check line, with the new Front (`refreshedFront`). */
  refresh: { noteId: string; front: string }[];
}

export interface VerbCardInput {
  notes: ReadonlyMap<string, Note>;
  cards: readonly Card[];
  practice: readonly PracticeRecord[];
  /** A language deck's skill settings, as Skill cards keeps them (`skillSettingsIn`). */
  settingsOf: (deck: string) => { on: boolean; auto: boolean; off: readonly string[] };
  /** A card's review log, for the cards `learnedCandidates` names; others are never asked. */
  logOf: (cardId: string) => readonly Pick<ReviewLogEntry, 'rating' | 'reviewedAt'>[];
  /** The learner's settled verbs in a language deck (`tenseVerbs`). */
  verbsIn: (deck: string) => readonly TenseVerb[];
  languageOf: (deck: string) => Language | undefined;
  now: Date;
  dayStartsAtHour: number;
}

/** The language deck above a Skills subdeck ("Español::Skills" is "Español"). */
const languageDeckOf = (skillsDeck: string): string => skillsDeck.replace(/::Skills$/, '');

/** Verb cards worth reading the review log of: running, reviewed, and spaced three weeks or more (the rest can't be learned yet). */
export function learnedCandidates(notes: ReadonlyMap<string, Note>, cards: readonly Card[]): string[] {
  return cards.filter((c) => {
    const n = notes.get(c.noteId);
    return n && verbCardOf(n.tags) && !setAsideOf(n.tags) && !c.suspended && !c.retired && c.sched.state === 2 && c.sched.scheduledDays >= LEARNED_GAP_DAYS;
  }).map((c) => c.id);
}

/**
 * What one pass does: in each language deck whose Skills subdeck has tense cards (case cards) and whose skill cards are on,
 * automatic and with Tenses (Cases) switched on, verb cards (noun cards) added for the words that want one
 * (`verbCardsWanted`), only as many as keep `VERB_CARDS_A_DAY` waiting, so a deck's whole first tier isn't added at once;
 * the waiting ones released a couple a day (`verbReleases`, in any deck whose skill cards are on); and the ones done with
 * set aside (`verbLearned`).
 */
export const planVerbCards = (input: VerbCardInput): VerbCardPlan => atOnce(verbCardSteps(input));

/** `planVerbCards` in steps: it reads the whole collection while a session's first card is up, so the session runs it in slices (`inSlices`). */
export function* verbCardSteps(input: VerbCardInput): Generator<void, VerbCardPlan> {
  const { notes, cards, practice, now, dayStartsAtHour: H } = input;
  const cardsOf = new Map<string, Card[]>();
  for (const c of cards) if (!c.retired) cardsOf.set(c.noteId, [...(cardsOf.get(c.noteId) ?? []), c]);
  // The Skills subdecks with tense or case cards, and the verb and noun cards in each.
  const skillDecks = new Map<string, { language: Language; kind: WordCardKind }>();
  const wordNotes: { note: Note; wordNoteId: string; language: Language; kind: WordCardKind }[] = [];
  for (const n of notes.values()) {
    yield;
    const drill = drillOfTags(n.tags);
    const kind = KINDS.find((k) => WORD_CARDS[k].group === drill?.step.group);
    if (drill && kind && n.deck.endsWith('::Skills')) skillDecks.set(`${n.deck}|${kind}`, { language: drill.language, kind });
    const word = verbCardOf(n.tags);
    if (word) wordNotes.push({ note: n, ...word });
  }
  const plan: VerbCardPlan = { add: [], release: [], learned: [], refresh: [] };

  const states: VerbCardState[] = [];
  // Takes cards (takesCards.ts) the learner has checked are released the same way, a couple a day.
  for (const note of notes.values()) {
    const takes = takesCardOf(note.tags);
    if (!takes || note.tags.includes(SKILL_UNCHECKED_TAG)) continue;
    const settings = input.settingsOf(languageDeckOf(note.deck));
    for (const c of cardsOf.get(note.id) ?? []) {
      states.push({ id: c.id, language: takes.language, kind: 'takes', suspended: c.suspended, fresh: c.sched.state === 0, startedToday: startedToday(c, now, H), setAside: !!setAsideOf(note.tags), paused: !settings.on, order: Number(note.id) || 0 });
    }
  }
  for (const { note, wordNoteId, language, kind } of wordNotes) {
    yield;
    const settings = input.settingsOf(languageDeckOf(note.deck));
    const aside = !!setAsideOf(note.tags);
    const front = refreshedFront(note.fields.Front ?? '', language, input.verbsIn(languageDeckOf(note.deck)).find((v) => v.noteId === wordNoteId), kind);
    if (front) plan.refresh.push({ noteId: note.id, front });
    for (const c of cardsOf.get(note.id) ?? []) {
      states.push({ id: c.id, language, kind, suspended: c.suspended, fresh: c.sched.state === 0, startedToday: startedToday(c, now, H), setAside: aside, paused: !settings.on, order: Number(note.id) || 0 });
    }
    // Learned: every form it asks right once, and the card right three times running at three weeks or more.
    const word = input.verbsIn(languageDeckOf(note.deck)).find((v) => v.noteId === wordNoteId);
    const live = (cardsOf.get(note.id) ?? []).filter((c) => learnedCandidates(notes, [c]).length);
    if (!aside && word && live.length) {
      const keys = irregularQuestions(language, word, verbCardTenses(language, runningTenses(notes.values(), cards, languageDeckOf(note.deck), kind), kind)).map((q) => q.key);
      const history = practice.filter((r) => r.noteId === wordNoteId);
      if (live.every((c) => verbLearned(keys, history, input.logOf(c.id)))) plan.learned.push({ noteId: note.id, cardIds: (cardsOf.get(note.id) ?? []).map((c) => c.id) });
    }
  }
  const learnedIds = new Set(plan.learned.flatMap((l) => l.cardIds));
  plan.release = verbReleases(states.filter((s) => !learnedIds.has(s.id)));

  for (const [key, { language, kind }] of skillDecks) {
    yield;
    const skillsDeck = key.slice(0, key.lastIndexOf('|'));
    const deck = languageDeckOf(skillsDeck);
    const settings = input.settingsOf(deck);
    if (!settings.on || !settings.auto || settings.off.includes(WORD_CARDS[kind].group) || input.languageOf(deck) !== language) continue;
    const here = wordNotes.filter((v) => v.kind === kind && v.language === language && languageDeckOf(v.note.deck) === deck);
    const waiting = here.filter((v) => (cardsOf.get(v.note.id) ?? []).some((c) => c.suspended && c.sched.state === 0) && !setAsideOf(v.note.tags)).length;
    const room = Math.max(0, VERB_CARDS_A_DAY - waiting);
    if (!room) continue;
    const have = new Set(here.map((v) => v.wordNoteId));
    const wanted = verbCardsWanted(language, input.verbsIn(deck), practice, have, (id) => isFirstTier(notes.get(id)?.deck ?? ''), kind);
    for (const verb of wanted.slice(0, room)) plan.add.push({ skillsDeck, language, verb, kind });
  }
  return plan;
}
