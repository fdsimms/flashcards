import { deckNameLanguage, LANG_TAGS } from '../core/cards';
import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { GRAMMAR_STEP_PREFIX, SKILL_COVERED_TAG, SKILL_LEARNED_TAG, SKILL_STOPPED_TAG, SKILL_UNCHECKED_TAG } from '../core/skillTag';
import type { Language } from '../reader/api';
import { drillBack, drillFront, drillTags, DRILL_STEPS, FRAME_LANGUAGES, frameGroupId, frameGroupTheme, frameSelfCheck, FRAMES_STEPS, GRAMMAR_SELF_CHECK, GROUP_TITLES, NAMES_SELF_CHECK, patternRules, SKILL_NOTE_TYPE, SKILL_TAG, SKILLS_SUBDECK, skillDrafts, skillGroups, skillWordDrafts, stepWaits, type SkillGroupInfo } from './skills';
import { SKILL_WORD_NOTE_TYPE } from './skillWords';
import { CATEGORY_LABELS, ENGLISH_SLOT, FRAME_THEMES, FRAMES_STEP_PREFIX } from './frames';

/**
 * Everything the MCP's daily job needs to add skill cards (server/mcp/franki_mcp/skills.py), written
 * out of this app's own definitions to server/mcp/franki_mcp/skill_catalog.json: which language a deck
 * name means, each language's groups, and the notes each group adds. The server has no copy of the
 * skills to keep in step; `tests/tools/skillCatalog.test.ts` fails when the file is stale, and
 * `npm run catalog:skills` rewrites it.
 *
 * Sentence frames and grammar points are the exception, because the learner writes frames of their own (userFrames.ts, kept in the
 * collection): their cards are built on the server from the frames in use (frames_catalog.json and the collection's
 * `frankiFrames`) with `frameCards`, the frames card's sides written out of the app's own functions. The steps' titles
 * are worked out there by `framesSteps`' rule, and tests/fixtures/skill-frame-vectors.json, which both test suites run,
 * holds the server's cards to the ones `skillDrafts` writes, the app's frames and the learner's alike.
 */
export interface SkillCatalog {
  noteType: string;
  /** The note type the words a skill needs are written in. */
  wordNoteType: string;
  tag: string;
  subdeck: string;
  /** A takes card's Front and Back, `{language}` and `{entry}` to fill in (takes.py). */
  takesCard: { front: string; back: string };
  /** The drill steps that wait on the step before (`DrillStep.after`) or on the deck's words (`stepWaits`): resuming paused skill cards leaves them suspended for Review to release. */
  laterSteps: string[];
  /** The tags that keep a skill card suspended through a resume: one set aside (`setAsideOf`), or with sentences not checked yet (takesCards.ts). */
  setAsideTags: string[];
  /** The names a deck's name is searched for (`deckNameLanguage`), each with its language code, or null for a language with no skill cards. */
  deckKeys: [string, string | null][];
  /** Deck names with the language the app reads from each: the MCP's `language_of_deck` is tested against them, so the two can't drift. */
  deckExamples: [string, string | null][];
  /**
   * Every Sentence frames theme's group (`frames-go`), and the languages whose decks offer frames (`FRAME_LANGUAGES`). A frame
   * the learner writes can put any theme in any of those languages, so its switch is there even where the app has no frames
   * of its own. A theme's cards are not in `languages`: the server builds them from `frameCards`.
   */
  frameGroups: { id: string; theme: string; title: string }[];
  frameLanguages: string[];
  /**
   * How a frames card is written: `front`, `back` (a pattern with no romanization) and `backRoman` with `{language}`, `{title}`,
   * `{category}`, `{pattern}` and `{roman}` where the values go, each escaped as HTML first; `tags` with `{step}` and `{lang}`. A
   * step is `stepPrefix`, the language and the frame's id; its title is the frame's English with `englishSlot` (the slot and
   * the article before it) as the catalog's `slotMark` (frames_catalog.json), or only `{}` as it when an earlier frame in the
   * language has that title already; a pattern's `gap` is shown as `slotMark` too;
   * `{category}` is the label of the first kind of word the slot takes. Every frames card waits for its words (`suspended`).
   */
  frameCards: {
    stepPrefix: string;
    englishSlot: string;
    categoryLabels: Record<string, string>;
    front: string;
    /** The front of a frame said with names of its own (a pattern with `names`), in place of `front`. */
    frontNames: string;
    back: string;
    backRoman: string;
    tags: string[];
    suspended: boolean;
  };
  /**
   * How a grammar point's card is written (src/tools/grammarCards.ts), since a frame the learner adds can name a point too: one
   * card per point a language's patterns name (frames_catalog.json's `points`, for the title and the order) that has a pattern not
   * marked `later`. `front` and `tags` are filled as a frames card's are, the step being `stepPrefix` and the point's id; `back`
   * takes `{rules}`, a `line` (or `lineRoman`) for each of the point's patterns not marked `later`, in the frames' order.
   * Every one waits for its turn and its words (`suspended`). The group is `group`, after a language's other groups and before
   * its frames themes; a frame whose point has a card gets no frames card.
   */
  grammarCards: {
    group: { id: string; title: string };
    stepPrefix: string;
    front: string;
    line: string;
    lineRoman: string;
    back: string;
    tags: string[];
    suspended: boolean;
  };
  /** Every language, with the groups the app's own definitions give it apart from Sentence frames (none for English, whose only skill cards are frames the learner wrote). */
  languages: Record<string, {
    name: string;
    groups: {
      id: string;
      title: string;
      notes: { front: string; back: string; tags: string[]; suspended: boolean }[];
      /** The words the skill needs, as notes of `wordNoteType`: added too when the deck lacks them (`missingWordDrafts`). */
      words: { fields: Record<string, string>; tags: string[] }[];
    }[];
  }>;
}

/** Deck names that test the rules of `deckNameLanguage`: whole words, top level first, scripts without spaces. */
const DECK_EXAMPLES = [
  'Thai', '🐟 Norsk', 'Polski', 'Deutsch::Verbs', 'Trivia', 'Japanese', 'Italiano', '👅 Languages::🐘 ภาษาไทย::Tier 1',
  'ภาษาไทยพื้นฐาน', 'ไทย', '👅 Languages::🍥 日本語', 'Trivia::Geography::Thailand', 'Trivia::Greek mythology', 'Prussian history',
  'Gdansk trip', 'Russian::Polish cognates', 'Polish for Thai speakers', 'Spanish::French false friends', 'thai-thai', 'Español (México)',
];

/** A group as the catalog writes it: its notes and the words it needs. */
const catalogGroup = (l: Language, g: SkillGroupInfo) => ({
  id: g.id,
  title: g.title,
  notes: skillDrafts(l, LANGUAGES[l].name, [g.id]).map((d) => ({ front: d.fields.Front, back: d.fields.Back, tags: d.tags, suspended: d.suspended })),
  words: skillWordDrafts(l, [g.id]).map((d) => ({ fields: d.fields, tags: d.tags })),
});

/** A language's Sentence frames groups, with the frames in use (the learner's too, once `applyUserFrames` has them), as the server builds them from `frameCards`. */
export const frameCatalogGroups = (l: Language) => skillGroups(l).filter((g) => frameGroupTheme(g.id)).map((g) => catalogGroup(l, g));

/** A language's Grammar group, with the points the frames in use name, as the server builds it from `grammarCards`; none where no pattern names a point. */
export const grammarCatalogGroups = (l: Language) => skillGroups(l).filter((g) => g.id === 'grammar').map((g) => catalogGroup(l, g));

export function skillCatalog(): SkillCatalog {
  // Any language can have skill cards: an English deck has frames only when the learner writes one.
  const languageOfSpeech = (speech: string) => LANGUAGE_ORDER.find((l) => LANGUAGES[l].speech === speech) ?? null;
  return {
    noteType: SKILL_NOTE_TYPE,
    wordNoteType: SKILL_WORD_NOTE_TYPE,
    tag: SKILL_TAG,
    subdeck: SKILLS_SUBDECK,
    // A takes card's sides with `{language}` and `{entry}` to fill in (takes.py writes them; takesCards.ts reads the list on its Back).
    takesCard: {
      front: drillFront('{language}', GROUP_TITLES.takes, '{entry}', 'Say the sentence in the language, using what the word takes.'),
      back: drillBack('<ol></ol>'),
    },
    // The steps added suspended, as the app adds them (`stepWaits`): one waits for its turn, its words, or verbs and nouns to ask.
    laterSteps: DRILL_STEPS.filter((s) => LANGUAGE_ORDER.some((l) => stepWaits(s, l))).map((s) => s.id),
    setAsideTags: [SKILL_STOPPED_TAG, SKILL_COVERED_TAG, SKILL_LEARNED_TAG, SKILL_UNCHECKED_TAG],
    deckKeys: Object.entries(LANG_TAGS).map(([key, speech]) => [key, languageOfSpeech(speech)]),
    deckExamples: DECK_EXAMPLES.map((deck) => {
      const speech = deckNameLanguage(deck);
      return [deck, speech ? languageOfSpeech(speech) : null];
    }),
    frameGroups: FRAME_THEMES.map((t) => ({ id: frameGroupId(t.id), theme: t.id, title: `${GROUP_TITLES.frames}: ${t.title}` })),
    frameLanguages: [...FRAME_LANGUAGES],
    frameCards: {
      stepPrefix: FRAMES_STEP_PREFIX,
      englishSlot: ENGLISH_SLOT.source,
      categoryLabels: { ...CATEGORY_LABELS },
      front: drillFront('{language}', GROUP_TITLES.frames, '{title}', frameSelfCheck('{category}')),
      // One said with names of its own, not the deck's words (`FramePattern.names`).
      frontNames: drillFront('{language}', GROUP_TITLES.frames, '{title}', NAMES_SELF_CHECK),
      back: drillBack(patternRules('{pattern}', undefined)),
      backRoman: drillBack(patternRules('{pattern}', '{roman}')),
      tags: drillTags('{step}', '{lang}'),
      suspended: FRAMES_STEPS.every((s) => stepWaits(s, s.language)),
    },
    grammarCards: {
      group: { id: 'grammar', title: GROUP_TITLES.grammar },
      stepPrefix: GRAMMAR_STEP_PREFIX,
      front: drillFront('{language}', GROUP_TITLES.grammar, '{title}', GRAMMAR_SELF_CHECK),
      line: patternRules('{pattern}', undefined),
      lineRoman: patternRules('{pattern}', '{roman}'),
      back: drillBack('{rules}'),
      tags: drillTags('{step}', '{lang}'),
      suspended: true,
    },
    languages: Object.fromEntries(LANGUAGE_ORDER.map((l) => [l, {
      name: LANGUAGES[l].name,
      groups: skillGroups(l).filter((g) => !frameGroupTheme(g.id) && g.id !== 'grammar').map((g) => catalogGroup(l, g)),
    }])),
  };
}
