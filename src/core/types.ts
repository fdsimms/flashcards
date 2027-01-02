import type { ParadigmKind } from './paradigm';
import type { Picture } from './noteIcon';
import type { AppFont } from './fonts';
import type { Segment } from './highlight';
import type { GrammarCell } from './wordGrammar';
import type { ClassSpan } from './thaiClass';
import type { Aspect } from './aspectTags';
import type { GoalResult } from './dailyGoal';

/**
 * forward / reverse / audio are Omnilanguage's cards (native renderer). `t<ord>` is a card of any
 * other note type, rendered from its Anki template with that ordinal (cloze number - 1 for cloze).
 */
export type CardKind = 'forward' | 'reverse' | 'audio' | `t${number}`;

export interface Note {
  id: string;
  deck: string;
  model: string;
  fields: Record<string, string>;
  tags: string[];
}

/** Serializable FSRS state (dates as ISO strings so it round-trips through SQLite/JSON). */
export interface SchedState {
  due: string;
  stability: number;
  difficulty: number;
  elapsedDays: number;
  scheduledDays: number;
  learningSteps: number;
  reps: number;
  lapses: number;
  /** 0 New, 1 Learning, 2 Review, 3 Relearning (ts-fsrs State enum) */
  state: number;
  lastReview: string | null;
}

export interface Card {
  id: string;
  noteId: string;
  kind: CardKind;
  suspended: boolean;
  /**
   * The note no longer generates this kind (GenerateReverse / GenerateAudioCard turned off and
   * re-imported). Kept apart from `suspended`, which comes from Anki, so a re-import that doesn't
   * carry suspension (TSV) can't undo one, and a kind turned back on brings its history back.
   */
  retired: boolean;
  /**
   * The Anki card this is (Anki's card id), when it came from an Anki collection. Answers are
   * written back to that card in the kept collection (src/anki/writeback.ts).
   */
  ankiId?: string;
  /**
   * When Anki buried the card (its `mod` time, ISO), if it's buried: held back until the next
   * study day, as Anki does with a card's siblings once one is answered. `isBuried` (queue.ts)
   * decides; a card buried on an earlier day is studied as usual.
   */
  buriedAt?: string;
  /**
   * The card's own deck, when it isn't its note's (`Note.deck`): Anki keeps a deck per card, and a
   * note's cards can sit in different decks. `cardHomeDeck` (deckTree.ts) reads it.
   */
  deck?: string;
  /** The Anki filtered deck the card is in, if any: it's studied there, not in its own deck (`cardDeck`). */
  filteredDeck?: string;
  /** A new card's position in Anki's new-card order (the card's `due` while it's new): lowest first. */
  position?: number;
  /** When Anki last changed the card (its `mod`, unix seconds): part of the seed for Anki's review order. */
  ankiMod?: number;
  /** The card's `due` in its filtered deck: its place in the deck's order. */
  filteredDue?: number;
  /** In a preview filtered deck (Anki's queue 4): when it's shown again, ISO. */
  previewDue?: string;
  /** Anki's flag: 1 red, 2 orange, 3 green, 4 blue, 5 pink, 6 turquoise, 7 purple; none when missing or 0. */
  flag?: number;
  sched: SchedState;
}

/**
 * Which of a card's siblings (the other cards of its note) are held back until the next study day
 * once it's answered: the Anki preset's Burying options.
 */
export interface BurySettings {
  new: boolean;
  reviews: boolean;
  interdayLearning: boolean;
}

/**
 * The order a deck's cards come up in, from its Anki preset (DeckConfig.Config fields 30 to 34),
 * as Anki's enum values: `newMix` and `interdayLearningMix` 0 mix with reviews, 1 after reviews,
 * 2 before reviews; `newSortOrder`, `reviewOrder` and `newGatherPriority` as in
 * proto/anki/deck_config.proto. `src/core/order.ts` applies them.
 */
export interface StudyOrder {
  newMix: number;
  interdayLearningMix: number;
  newSortOrder: number;
  reviewOrder: number;
  newGatherPriority: number;
}

/** A limit set for one day only (Anki's Custom Study "increase today's limit"): `day` is the study day's key (`dayKeyOf`). */
export interface DayLimit {
  limit: number;
  day: string;
}

/** A deck's study settings, from its Anki preset: FSRS parameters and daily limits. */
export interface DeckParams {
  /** FSRS weights. Empty means the preset was never optimized: use the defaults. */
  weights: number[];
  desiredRetention: number;
  /** Days. */
  maxInterval: number;
  /** Daily limits from the Anki preset. Missing means the app's defaults (`src/core/config.ts`). */
  newPerDay?: number;
  reviewsPerDay?: number;
  /** Missing (a deck with no Anki preset) buries nothing. */
  bury?: BurySettings;
  /** The preset's learning and relearning steps, in minutes. Missing means ts-fsrs's (1m 10m, and 10m). */
  learnSteps?: number[];
  relearnSteps?: number[];
  /** A card lapsing `threshold` times becomes a leech: tagged, and suspended too when `suspend`. */
  leech?: { threshold: number; suspend: boolean };
  order?: StudyOrder;
  /** The Anki preset it uses (its config id): the load balancer counts cards by preset. */
  presetId?: number;
  /** The preset's easy days, Monday to Sunday (1 normal, 0 minimum, anything else reduced). */
  easyDays?: number[];
  /** Whether an Anki template card plays its sounds on its own when a side is shown. Missing means yes, Anki's default. */
  autoplay?: boolean;
  /** The deck's own description, as Anki keeps it (HTML, or Markdown): its overview shows it (`deckDescriptionText`). */
  description?: string;
  /** Anki's Auto Advance settings for the deck's preset, when it sets any seconds (src/core/autoAdvance.ts). */
  autoAdvance?: import('./autoAdvance').AutoAdvance;
  /** Whether replaying the answer side plays the question's sounds first (Anki's "Skip question when replaying answer" off). Missing means yes, Anki's default. */
  replayQuestion?: boolean;
  /** The most time one answer records, in seconds (Anki's "Maximum answer seconds"). Missing means 60, Anki's default. */
  maxAnswerSecs?: number;
  /** Anki's "Show answer timer": Review shows how long the card has been up. Missing means no, Anki's default. */
  showTimer?: boolean;
  /** Anki's "Stop timer on answer": the timer stops when the answer is shown. */
  stopTimerOnAnswer?: boolean;
  /** Today-only limits that replace `newPerDay` / `reviewsPerDay` on their day. */
  newLimitToday?: DayLimit;
  reviewLimitToday?: DayLimit;
  /**
   * Set for an Anki filtered deck: it has no limits, and studies with each card's own deck's
   * settings. Without rescheduling it only previews, showing a card again after Again, Hard or
   * Good by `previewSecs` (0 finishes it).
   */
  filtered?: { reschedule: boolean; previewSecs?: { again: number; hard: number; good: number } };
}

/**
 * Collection-wide scheduling settings from the Anki collection's config: when the study day
 * starts (Anki's "Next day starts at"), the learn-ahead limit, and two options of Anki's v3
 * scheduler. Defaults are Anki's.
 */
export interface CollectionSettings {
  dayStartsAtHour: number;
  learnAheadMinutes: number;
  newCardsIgnoreReviewLimit: boolean;
  applyAllParentLimits: boolean;
  /** When the collection was created (`col.crt`, unix seconds, at a day's start): Anki numbers days from it. */
  collectionCreated?: number;
  /** The time zone it was created in (`creationOffset`, minutes west of UTC), which Anki dates the creation by. */
  creationOffset?: number;
  /** Anki's load balancer (`loadBalancerEnabled`), on unless turned off. */
  loadBalancer?: boolean;
  /** Anki's session time limit (`timeLim`, Preferences, Review), in seconds; 0 or missing is off. */
  timeLimitSecs?: number;
  /** "Show next review time above answer buttons" (`estTimes`), on unless turned off. */
  showIntervals?: boolean;
  /** "Show remaining card count" (`dueCounts`), on unless turned off. */
  showRemaining?: boolean;
  /** The flags' own names (`flagLabels`, Anki's Rename flag), by number as text ("1" is red); a flag not in it keeps its color's name. */
  flagLabels?: Record<string, string>;
}

export interface ReviewLogEntry {
  cardId: string;
  /** 1 Again, 2 Hard, 3 Good, 4 Easy */
  rating: 1 | 2 | 3 | 4;
  reviewedAt: string;
  state: number;
  due: string;
  stability: number;
  difficulty: number;
  /**
   * The answer was to a learning step that had crossed into a later day (Anki's queue 3), which
   * counts as a review today. Anki's review log tells by `lastIvl`; Franki's table keeps it here.
   */
  interday?: boolean;
  /**
   * The deck the card was answered in (a filtered deck, when it was in one). A rescheduling
   * filtered deck sends a card home once it's a review, a card can be moved to another deck, and
   * Anki's review log doesn't say where an answer was given, so today's counts read it here
   * (`answersFrom`), as Anki's deck counter counts the answer there. Rows from before every answer
   * kept it hold only a filtered deck.
   */
  deck?: string;
  /** What was wrong, when the answer was Again with a reason chosen (`MissReason.key`, src/core/misses.ts), or the senses marked as missed with any rating (`sense:2`, src/core/senseMarks.ts). Franki's own: never sent to Anki. */
  miss?: string;
}

export interface RenderedSide {
  /** Labeled blocks shown in order. */
  blocks: {
    label?: string;
    text: string;
    emphasis?: boolean;
    /** Anki's `{{hint:Field}}`: the text stays hidden behind a tap-to-show link with this label. */
    tapLabel?: string;
    /** With `tapLabel`: stays behind the tap even where hidden lines are otherwise opened (the answer side, the show-hints setting). */
    tapOnly?: boolean;
    /**
     * What the block is, for layout: `chips` are small tags (`chips` holds them), the `example*`
     * blocks are one example sentence's lines (set tight together), a `note` is set off in a
     * callout, `grammar` is the Grammar box: what kind of word it is (`pattern`) and its forms, each under its name (`cells`; wordGrammar.ts), and `wanted` is the short line
     * under a reverse card's meaning that says which of the words with that meaning is asked for
     * (`wantedLine` in synonyms.ts), `counting` is a Thai noun counted with its counting word (`rows`: label the counting word, value the counted phrase), a `gloss` is a meaning shown under the word it translates,
     * smaller and quieter than that word (the audio card's back), and `reading` is a Japanese word's kana, which the
     * screen leaves out when furigana shows it over the word already, a `sense` is the short line under a meaning that says which sense of it the card means (the Sense field), a `transliteration` is the word's romanization, set larger than an example's, `contrast` is the "not this word" box under an answer's Sense (`rows`: label the English sense the word doesn't cover, value the word that does; senseContrast.ts), `pronunciation` is the word's IPA, which opens what its symbols mean when the language has a guide (ipaGuide.ts), `takes` is what the word takes (a case, a preposition: KeyForms' takes line), a pill under the word on an answer, `asks` is a reverse card's noun prompt as stacked blanks, one per form to give (`rows`: label the form's name, value its blank; nounAnswer.ts), `aspect` heads a Russian or Polish verb's reverse front (the aspect's name, what it means in `detail`), and `falseFriend` the badge on a word that looks like an English one but means something else (falseFriend.ts). an `answerPill` is a skill card's answer as a headline pill (`color` tints it). A block with no role is plain labeled text.
     * On a listening card that played a sentence (reader/heardSentence.ts), `heard` is that sentence with its word marked, `heardMeaning` and `heardRomanized` go with it, `ask` is the question on its front, and `rate` says what the rating is about. `soundAlikes` names the words a listening card's word sounds the same as (`rows`: label the word, value its meaning; soundAlikes.ts).
     */
    role?: 'answerPill' | 'heard' | 'heardMeaning' | 'heardRomanized' | 'ask' | 'rate' | 'chips' | 'example' | 'exampleRomanized' | 'exampleTranslation' | 'note' | 'grammar' | 'counting' | 'wanted' | 'gloss' | 'meaning' | 'reading' | 'sense' | 'transliteration' | 'contrast' | 'picture' | 'pronunciation' | 'takes' | 'falseFriend' | 'asks' | 'aspect' | 'soundAlikes';
    /** The note's drawings (its Icon field, noteIcon.ts). On a `picture` block, whose `text` is what a screen reader says for them;
     * or on a `meaning` or `gloss` block with `senses`, one for each, drawn over them. */
    pictures?: Picture[];
    /** The note field this block shows whole, when the card lets it be edited in place (Mnemonic, Notes; see `editField.ts`). */
    field?: 'Mnemonic' | 'Notes';
    /** The block's field HTML (Mnemonic, Notes, Kanji or Hanzi, Etymology), set only when it has bold, italic or underline, so the card draws them (`formattedRuns`); `text` is the same words as plain text. */
    html?: string;
    /** The word's reading in kana (a Japanese Entry's KanaReading), for furigana over it once the answer shows (furigana.ts). */
    reading?: string;
    /** A `reading` block's kana and its pitch accents from the accent dictionary (accentDictionary.ts), which the screen draws over the morae. */
    pitch?: { reading: string; accents: number[] };
    chips?: string[];
    /** The chip in `chips` that opens the Norwegian word tone help (`withToneChip`), tapped on the back. */
    toneChip?: string;
    /** A `grammar` block's top line: what kind of word it is ("Strong verb. The prefix ab splits off."). */
    pattern?: string;
    /** A `grammar` block's forms, each under the name of what it is ("genitive", "past", "takes"). */
    cells?: GrammarCell[];
    /** On a `grammar` block: the row that opens the word's whole table. */
    table?: { kind: ParadigmKind; noteId: string };
    /** A `meaning` or `gloss` block's senses, each without its number, when the Meaning numbers two or more and this side is an answer (senseMarks.ts). */
    senses?: string[];
    /** With `senses`: the reading each sense takes (index 0 is sense 1), for a word read differently by meaning; the screen heads each run of senses with its reading (readings.ts). */
    senseReadings?: string[];
    /** A `counting` block's lines, an `asks` block's forms, a `soundAlikes` block's words, or a `contrast` block's pairs. */
    rows?: { label: string; value: string; /** A `counting` row's note on what its counting word counts: "hàeng" and "places and institutions". */ counts?: { roman: string; what: string }; /** A `counting` row whose counting word is the word itself (`COUNTS_ITSELF`). */ itself?: boolean }[];
    /** Shown dimmed before an emphasized word: этот / эта / это before a Russian noun, as Anki's template does. */
    prefix?: string;
    /** The gender whose color `prefix` takes when the word has none of its own: Polish's ci before a plural of men, masculine's. */
    prefixGender?: 'm' | 'f' | 'n';
    /**
     * The word's grammatical gender (m, f, n), when the Gender field says one: the screen colors the word's
     * article (or the Russian prefix) with it, and the dot on the gender chip. Display only.
     */
    gender?: 'm' | 'f' | 'n';
    /**
     * A Thai word split at the consonant that starts each syllable, with its class (thaiClass.ts): the screen
     * colors those letters once the answer shows. Set only where the word's tones could be read with certainty.
     */
    classes?: ClassSpan[];
    /** A Norwegian word's tone, written after it once the answer shows ("²"; norwegianTones.ts, `toneMark`). */
    toneMark?: string;
    /** A count after the word (Thai's two and classifier), written straight after it on its line (nounAnswer.ts). */
    extras?: string;
    /** The forms a noun's meaning → word answer gives after the word (the definite and the plural, the genitive): shown on a smaller line under it, not on the word's own line (nounAnswer.ts, `nounForms`). */
    forms?: string[];
    /** The `prefix` and `extras` are a count (Thai's two and classifier, written with no space): the screen draws them in their own shade, as an article is. */
    extrasCounted?: boolean;
    /** A word written with its stress mark (the Stress field), split around the stressed vowel for the screen to color (stress.ts). */
    stress?: Segment[];
    /** A reverse card's English prompt for a noun: its gender, which the screen underlines it in when the setting is on (`showGenderCue`). */
    genderCue?: 'm' | 'f' | 'n';
    /** A `chips` block's Register chip, as written: the screen tints it by kind (register.ts). */
    register?: string;
    /** A `chips` block's verb aspect, from the note's tags (aspectTags.ts): its chip takes the aspect's color. Display only. */
    aspect?: Aspect;
    /** A `takes` block's example of it in use, from the takes line's bracket (dzwonić do kogoś). */
    detail?: string;
    /** An `exampleTranslation` block's word-for-word reading (ContextLiteral), shown under the natural translation. */
    literal?: string;
    /** An `example` block's tag, what that sentence shows ("skill", "event"), from ContextLabels. */
    tag?: string;
    /**
     * Set on an `example` block that is the line the word was met in (the Source field) rather than an
     * example sentence: where it was met (the title), which may be empty. The box is headed "From" and this.
     */
    source?: string;
    /** A Thai romanization: the screen colors each syllable by its tone (src/core/toneColors.ts). Display only. */
    tones?: boolean;
    /**
     * The text split around the words to highlight: the card's word in its example sentence, as
     * the note marks it in bold or else found by searching (`fieldSegments`).
     */
    segments?: Segment[];
    /** An `answerPill` block's tint, a `#rrggbb`: the pill's fill is that color's quiet tint and its text the color itself. Display only. */
    color?: string;
    /** What the card asks (a skill card's "Which class?"): shown with the question and left off once the answer is. */
    askOnly?: boolean;
    /** An SF Symbol drawn before the text (the screen draws it, so no emoji goes in `text`). */
    icon?: 'speaker.wave.2.fill';
  }[];
  /** Text to speak aloud for this side, if any. */
  speak?: string;
}

export interface RenderedCard {
  front: RenderedSide;
  back: RenderedSide;
  /** BCP-47 tag for TTS, when the language is known. */
  speechLang?: string;
  /**
   * The note's recorded audio (the media file named in its Audio field), played in place of TTS
   * wherever a side would speak, as Anki plays it. TTS is the fallback when there's none.
   * It plays only on `audioSide`: the Omnilanguage templates put {{Audio}} on the back of the
   * Front and Reverse cards and on the front of the Audio card. On a drill note it's the
   * recording of the answer, so playing it on the front would give the answer away.
   */
  audioFile?: string;
  audioSide?: 'front' | 'back';
  /** The example sentence a listening card plays in place of its word, once the word is well known (reader/heardSentence.ts). */
  sentence?: string;
  /** With `sentence`: the card's word plays before it. */
  wordFirst?: true;
  /**
   * The clip of the line in Source as it was said (the media file named in SourceAudio,
   * src/reader/heardLine.ts): the "From" box's speaker button plays it in place of the phone's voice.
   */
  sourceAudioFile?: string;
  /**
   * The front shows the word itself (an Omnilanguage forward card, which asks for the meaning).
   * Play there may play the recording, which gives nothing away, but nothing plays by itself:
   * hearing the word as it comes up would make a reading card a listening one.
   */
  frontShowsWord?: boolean;
  /**
   * A skill card's phone voice reads at normal speed rather than `OMNI_RATE`: it says a letter's name or a
   * short drill phrase, which the slower word speed made drag. A speed chosen in Voices still wins.
   */
  normalSpeed?: boolean;
}

/** A note type's Anki templates and styling, for rendering cards the way Anki does. */
export interface NoteType {
  name: string;
  kind: 'normal' | 'cloze';
  /** Field names in Anki's order, for mapping a TSV export by position. */
  fields: string[];
  css: string;
  /** In Anki's order; `ord` is the position. A cloze note type has one. */
  templates: { ord: number; name: string; front: string; back: string }[];
}

/**
 * A deck's settings made in this app, kept apart from `DeckParams` (which an Anki import replaces),
 * so a re-import never undoes them.
 */
export interface DeckSettings {
  /** Progress gate: new cards only while fewer than this many cards here are below Guru. */
  gateCap?: number;
  /**
   * Cards a day, reviews and new together, that Franki keeps this deck to by setting its own daily
   * new card limit each study day (`src/core/dailyGoal.ts`). Never set with `gateCap`
   * (`withoutGateUnderGoal`). Kept in the collection for a deck Anki has, like `gateCap`
   * (`src/anki/dailyGoals.ts`).
   */
  dailyGoal?: number;
  /**
   * What `dailyGoal` counts: absent for cards a day, `'minutes'` for minutes of study a day, priced by how
   * long this deck's answers take (`goalSeconds`). Kept in the collection beside the goal, under its own
   * config value for minutes, so an older app that doesn't know minutes never reads one as cards
   * (src/anki/dailyGoals.ts).
   */
  goalUnit?: 'minutes';
  /**
   * What `dailyGoal` holds to: absent keeps every one of the next 30 days at or under it, `'average'` keeps
   * their average at or under it, so some days run over. Kept in the collection in its own config value, so an
   * older app that doesn't know it keeps the deck to the stricter goal (src/anki/dailyGoals.ts).
   */
  goalFit?: 'average';
  /**
   * The deck is in the daily time budget (`src/core/timeBudget.ts`) at this weight (1, 2 or 4: Less, Normal,
   * More): Franki sets its daily new card limit each study day from what the budget leaves after every
   * deck's reviews. Never set with `dailyGoal` or `gateCap`. Kept in the collection with the budget's total
   * (`src/anki/timeBudget.ts`), so a sync carries it.
   */
  budgetWeight?: number;
  /** The latest day's tuning for `dailyGoal`, this phone's own, for Deck options to show. */
  goalTuned?: GoalResult;
  /**
   * What the goal's first tuning replaced, put back when the goal is turned off (`goalTurnedOff`): the
   * deck's own daily new limit in Anki, or Deck options' own limit, whichever the goal sets
   * (`goalTarget`); null where the deck had none of its own. Kept in the collection for a deck Anki has, so whichever
   * device turns the goal off puts it back (src/anki/dailyGoals.ts), and on the phone otherwise.
   */
  goalReplaced?: number | null;
  /**
   * Subdecks hidden on the deck list, for a deck Anki doesn't have. A deck in the kept collection
   * keeps this in Anki's own `study_collapsed` instead (src/anki/deckWrites.ts).
   */
  collapsed?: boolean;
  /**
   * A deck made on the deck list without an Anki collection: listed even while it holds no cards
   * (`listedDecks`). A deck made with one is Anki's, and listed from it.
   */
  created?: boolean;
  /**
   * Where the deck was dragged to among its siblings on the deck list (0 first; `compareDecks`).
   * Franki's own: Anki lists decks by name and keeps no other order. Unset, a deck comes after
   * those that have one, by name.
   */
  position?: number;
  /*
   * The settings below apply to the deck and its subdecks, unless a subdeck sets its own
   * (`inheritedSetting`). Undefined means the default.
   */
  /** Hold back lookalikes of a word just seen (default on). */
  keepLookalikesApart?: boolean;
  /** Study days a lookalike is held back: 1 is until tomorrow (default 1). */
  lookalikeDays?: number;
  /** Offer to show a card sooner when a lookalike may have given it away (default on). */
  offerSooner?: boolean;
  /** Hold back a compound word's new cards until its parts are known (default off; `heldCompoundCards`). */
  holdCompounds?: boolean;
  /** Days a word's forward card must be scheduled out before its new reverse card comes in; 0 never waits (default 7, `waitSettings`). */
  reverseWaitDays?: number;
  /** The same for a word's new listening card (default 3, `waitSettings`). */
  audioWaitDays?: number;
  /** Listening cards 21 days or more out, and those of a word that sounds like another, play their example sentence instead of the word (default on; `sentencesOn`). */
  sentenceListening?: boolean;
  /** How many of the deck's drill cards can start in a day (default 1, or 2 in a deck studied 20 minutes a day, `drillsPerDay`). */
  drillsPerDay?: number;
  /** Ask "imperfective or perfective?" on a Russian or Polish verb's front (default on). */
  aspectCheck?: boolean;
  /** Tagged cards first (`prioritySettings`): the switch. Set on a subdeck, it overrides the deck above. */
  priorityFirst?: boolean;
  /** The tags whose notes' new cards come first, separated by spaces as Anki writes them (one tag is all an older version saved). */
  priorityTag?: string;
  /** Days after Franki first saw the tag on a note that its new cards still come first (default 14). */
  priorityDays?: number;
  /** Study each subdeck of the deck in one stretch, in name order (default off, Anki's interleaved order). Set on a subdeck, it overrides the deck above. */
  /**
   * Seconds this deck's cards may take before Show answer. Past it, the rating `slowAnswerRating`
   * is outlined on the answer side, as a suggestion (`src/core/slowAnswer.ts`); unset or 0 is off. A
   * subdeck without its own takes its nearest ancestor's.
   */
  slowAnswerSecs?: number;
  /** The rating a slow answer suggests: 1 (Again, the default) or 2 (Hard). */
  slowAnswerRating?: 1 | 2;
  batchBySubdeck?: boolean;
  /*
   * For a deck with no Anki options preset (one made in Franki without an Anki collection), its own
   * and not inherited: the daily limits (`NEW_PER_DAY` and `REVIEWS_PER_DAY` when unset), and how a
   * note added to it starts (`startNoteFor`).
   */
  /** New cards a day. */
  newPerDay?: number;
  /** Reviews a day. */
  reviewsPerDay?: number;
  /** The language its notes are in, by its English name ("Spanish"); empty for none (trivia); unset, read from the deck's name. */
  noteLanguage?: string;
  /** A note added to it also asks the meaning, to answer in the language (Omnilanguage's GenerateReverse). */
  askBothWays?: boolean;
  /** The most that may come first, as a percent of the day's new cards (default 50). */
  priorityPercent?: number;
  /** Note id to when Franki first saw the tag on it, kept on the deck whose switch is on. */
  priorityStamps?: Record<string, string>;
  /**
   * The fonts this deck's cards are set in: one font is fixed (Deck font), several are randomized, one
   * per card for each review session (`cardFontFor`). An empty list means the app's font, and sets that
   * for a subdeck whose parent sets fonts; unset, the deck takes its parent's (`deckCardFonts`).
   */
  cardFonts?: AppFont[];
}
