import type { Language } from '../../reader/api';
import type { ToolId } from '../tools';

/**
 * The grammar book (docs/grammar.md, "The grammar book"): a language's grammar to browse, in chapters and by what you
 * want to say. A page is a grammar point of the catalog, by its id, or one of the book's own (`OwnPage`): something worth
 * a page with no sentences to find or practice (gender, word order), which the catalog can't hold, since each of its
 * points needs a finder on the server. All of it is in the app, so it opens offline and with Read & Listen off.
 */

/** A case as the Forms field's groups name it ("genitive · singular"). */
export type CaseName = 'nominative' | 'genitive' | 'dative' | 'accusative' | 'instrumental' | 'locative' | 'prepositional' | 'vocative';

/** One thing a small word does, told by where it sits: แล้ว after a verb, or between two actions. */
export interface WordUse {
  /** Names it for the rules that tell which use a sentence has (`hereIs`, smallWords.ts). */
  key: string;
  /** Where it sits: "Before the verb". */
  where: string;
  /** What it says there: "got to". */
  means: string;
  text: string;
  english: string;
  /** The page about this use. */
  page: string;
}

/** A word whose meaning goes by its place in the sentence. */
export interface SmallWord {
  word: string;
  /** Its meanings in a line: "can; to get; got to". */
  means: string;
  /** The pages about the word, which show all its uses: the first is the one a look up opens. */
  pages: readonly string[];
  uses: readonly WordUse[];
}

/** The ways to say an English word that has more than one: "can" is ได้, เป็น or ไหว. */
export interface EnglishWays {
  /** What someone types: ["can", "could"]. */
  says: readonly string[];
  /** What the ways share, in a line. */
  note?: string;
  rows: readonly { word: string; when: string; text: string; english: string; page: string }[];
}

/** One way a form is used, with a line that uses it. */
export interface Use { what: string; text: string; english: string }

/** What a case is for, and how its endings go: its row on the page of all the cases, and its own page. */
export interface CaseGuide {
  case: CaseName;
  /** Its page: one for the case, and the plural's where that is another ("nominative" is the word itself, its plural a page). */
  page?: string;
  pluralPage?: string;
  /** What it's for, in a few words: "Of, and what there isn't". */
  use: string;
  /** The words it comes after, in a few words: "After do, od, bez, dla, u". */
  after?: string;
  /** The ways it's used, each with a line: the top of its page, in place of the point's own text. */
  uses?: readonly Use[];
  /** How its endings go on nouns, for one and for more than one. */
  one: string;
  many: string;
}

/** A page of the book's own. */
export interface OwnPage {
  /** `<language>.book.<name>`, so it can't be a grammar point's id. */
  id: string;
  /** As the contents list it: "Gender". */
  name: string;
  /** What it's about, in a few words, as a point's `note` is. */
  note: string;
  /** Its text, in the markup of a point's `explanation` (`explanationBlocks`, src/core/grammar.ts). */
  explanation: string;
  /** Pages worth comparing it with, by id. */
  related?: readonly string[];
  /** What it shows from the deck or the tools besides its text: every case of one of the learner's nouns, an adjective of theirs in each case, the words that take a case, ได้ before and after their verbs, both verbs of their aspect pairs, Russian's verbs for going, or words told apart by their stress. */
  shows?: 'cases' | 'adjectives' | 'governors' | 'dai' | 'pairs' | 'going' | 'stress';
  /** The rest of its text, under what it shows, in the same markup. */
  more?: string;
  /** The Which word fits set it teaches (src/tools/contrasts.ts): the page is its words' rules and a few of its sentences. */
  contrast?: string;
  /** The Practice tool that asks what it teaches, and its button. The Grammar tool's drills come from Read & Listen's server, so a button for it shows only while that's on. */
  practice?: { tool: ToolId; params?: Readonly<Record<string, string>>; label: string };
  /** A screen the app already has for it, opened in place of a page. */
  screen?: 'sounds';
}

export interface Chapter { name: string; pages: readonly string[] }

/** Something to say, a line saying it, and the page that teaches it. `english` is the line's own, where a beginner can't sound it out. */
export interface Goal { goal: string; example: string; english?: string; page: string }

/** What the look up page says in a language: what can be typed there differs (a form of a word, or a small word). */
export interface LookUpWords {
  /** The search field on the contents. */
  search: string;
  /** The look up page's field, and what it says with nothing typed. */
  field: string;
  empty: string;
  /** What to try, as chips. */
  examples: readonly string[];
  /** Nothing found. */
  nothing: string;
  /** Its name in the app's search (src/core/spotlightItems.ts): "Look up a Polish form or ending". */
  title: string;
}

export interface GrammarBook {
  language: Language;
  /** What's on its cover: the language's own name for itself. */
  cover: string;
  chapters: readonly Chapter[];
  /** The chapter the contents open with. */
  firstOpen: string;
  lookUp: LookUpWords;
  pages: readonly OwnPage[];
  goals: readonly { name: string; rows: readonly Goal[] }[];
  cases: readonly CaseGuide[];
  /** Words whose meaning goes by where they sit, and English words with more than one way to say them. None in a language that says it with forms. */
  smallWords?: readonly SmallWord[];
  ways?: readonly EnglishWays[];
  /** Words that belong to a page and aren't in its name, for looking them up: "mnie" is on I, me, to me. */
  keywords: Readonly<Record<string, readonly string[]>>;
}
