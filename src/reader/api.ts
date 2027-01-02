// Read & Listen's server API (server/reader/src/franki_reader/app.py lists it; routes/ has the code).
// Every call sends the passphrase; the server's own error sentences are passed through, since
// they're written to be shown as they are.
//
// A route that answers with a Pydantic model has its types generated into apiTypes.gen.ts
// (`npm run api:types`), and the types here are aliases of those. The hand-written types below are
// the routes not converted yet: converting one means a response model on the server, rerunning
// that, and an alias here in place of the hand-written type.

import { OfflineError } from '../core/connection';
import type { Speaker } from '../core/speaker';
import { Refusal } from '../core/failure';
import type { Misheard } from '../core/misheard';
import { serverOutdated } from '../core/serverCopy';
import type { DrillQuestionIn, GrammarAnswer } from '../core/grammarDrills';
import type { LessonWordCandidate } from '../core/lessonWords';
import { parseWordTimes } from '../core/pitchWords';
import type { WaniKaniReport } from '../wanikani/stats';
import type { components } from './apiTypes.gen';
import { genreChoice, type Genre } from './genre';
import type { Judged } from './picture/lesson';
import type { Met } from './picture/meeting';
import type { Change } from './picture/picture';
import type { Drilled } from './picture/drill';
import type { Played } from './picture/play';
import type { Did } from './picture/selling';
import { isKnownLanguage, knownLanguagesOf, splitDecks } from './languages';
import type { VideoCaptions } from './youtubeCaptions';
import { registerChoice, type RegisterLevel } from './registerLevel';
import { isSlow } from './playbackRate';
import type { CramReport } from '../core/cramsReport';

/**
 * Where Read & Listen's server is: beside the Anki sync server, under /reader on the same domain
 * (server/Caddyfile), so the address comes from the sync settings rather than being typed in.
 */
export function readerAddress(syncServer: string): string {
  return syncServer.trim().replace(/\/+$/, '') + '/reader';
}

/** What a text being written is doing, in order (the server's TextStage). */
export type TextStage = 'writing' | 'translating' | 'recording';
type Schemas = components['schemas'];
/** What a Listening card and a Replying card ask, and what a reply said to one came to (src/tools/unitTalk.ts). */
export type TalkConversation = Schemas['ConversationOut'];
export type TalkOpener = Schemas['OpenerOut'];
export type ReplyCheck = Schemas['ReplyOut'];
export type UnitCards = Schemas['UnitCardsOut'];
/** A course unit as the server is told about it. */
export type UnitSent = Schemas['UnitIn'];

/** What adding a pasted text would give, before it's added (server/reader own_text.py, `preview`). */
export type OwnTextPreview = Schemas['OwnPreviewOut'];

// 'writing': a text is being written now. 'failed': the last write failed and the server is
// waiting before it tries that topic again by itself.
export type TopicState = Schemas['TopicOut']['state'];

export type Topic = Schemas['TopicOut'];

// `helper` and `phrase` are there when a word of its line goes with the form (a preposition, an auxiliary):
// "в" and "in hoods".
export type WordForm = { id: string; name: string; helper?: string; phrase?: string };

/** What the server suggests for a verb's aspect pair (server/reader aspect.py). `aspect_source` is always "ai": nothing checks it. */
export type AspectPair = {
  aspect: 'perfective' | 'imperfective' | null;
  partner: string | null;
  partner_meaning: string | null;
  aspect_source: 'ai' | null;
};

/** One kanji of a word (KANJIDIC2, server/reader/src/franki_reader/kanji.py): kun readings are written with a dot before the okurigana (さむ.い). */
export type WordKanji = { char: string; meanings: string[]; on: string[]; kun: string[]; strokes: number };

/**
 * A character of a series as X-Ray shows them, as far as the episode being read (server/reader/src/franki_reader/xray.py):
 * a few facts from the episodes up to it and nothing later. `here` is whether they turn up in the open text.
 */
export type StoryCharacter = { name: string; description: string; first_episode: number; here?: boolean; /** How the lines write the name when that isn't `name` (Thai's มะลิ for Mali). Empty or absent for a language in Latin letters, and from a server older than it. */ written?: string };

export type Word = {
  text: string;
  status: 'known' | 'partial' | 'unknown' | 'name' | null; // 'name': a name the model marked; null for spaces and punctuation
  gloss: string | null;
  // A compound known from deck words it splits into (เข้าใจ, from เข้า and ใจ) with no gloss of its
  // own: its parts' meanings ("to enter + heart"), which are not its meaning. Absent from a server older than it.
  parts?: string | null;
  lemma?: string | null; // the dictionary form, when it differs from the word (every language but Thai)
  translit?: string | null; // the pronunciation, when there is one (Thai's in Latin letters, Japanese's in kana)
  // The word's IPA, when there is some, and where it's from: Wiktionary's entry for the word as written, or
  // written by AI where Wiktionary has none. Absent from a server older than it, and null for a word with none.
  ipa?: string | null;
  // 'rules': Japanese, written from the kana reading by rule. 'parts': a Thai compound put together from its
  // words' Wiktionary entries, checked against its romanization.
  ipa_source?: 'wiktionary' | 'rules' | 'parts' | 'ai' | null;
  // How formal the word is where it's used: the deck note's own Register, else the one Claude gave it in its
  // text. '' for a word with none (and for a name); absent from a server older than it.
  register?: Register | '';
  // The series character a name word is (StoryCharacter.name), so a tap can show their card. Absent from a server older than X-Ray, and from any word that isn't a character's name.
  character?: string;
  stretch: boolean;
  deck: boolean; // a deck word, as against one known for being common (every language but Thai)
  wanikani?: boolean; // known for being learned in WaniKani (Japanese; absent from a server older than it)
  kanji?: WordKanji[] | null; // each kanji in a Japanese word, once, with its meanings and readings; null for a word with none, absent from a server older than it
  rank?: number | null; // its place among the language's 10,000 most common words (1 is the most common); null past the list's end; absent from a server older than it
  grammar: string | null; // the grammar point this word uses, if the text marks it (TextGrammar)
  // The grammatical form this word has in its line ("instrumental case"), when it's an inflected form and
  // the server could tell: the chip on its popup, which opens that form's FormPrimer. Absent from a server
  // older than it, and null for a word with no form to note. With a helper the popup says where the
  // meaning comes from ("в + prepositional: in hoods").
  form?: WordForm | null;
  // Set on the few known words of a text the reader hides behind a fill-in slot to type the form of (reader/formQuiz.ts;
  // server/reader/.../form_quiz.py picks them). Absent on every other word and from a server older than it.
  quiz?: boolean;
  // What a contracted word is made of ("σε + το" for στο, Greek, Spanish, French and German). Absent
  // from a server older than it, and null for any other word.
  contraction?: string | null;
  // When it's spoken in its line's audio, [start, end] in milliseconds (reader/spoken.ts), or in a podcast
  // episode from where its line starts. Absent for spaces and punctuation, a line recorded without timings, an
  // episode Azure didn't transcribe, a video, and a server older than them.
  time?: [number, number];
};

// Practice: used at least twice in each text. Avoid ("Don't know it" on screen): kept out.
// Normal ("Know it" on screen): allowed, and the least seen are worked in. Unset (never marked):
// allowed at most twice in a text, and marked in the reader. Only the server reports unset.
export type GrammarState = 'practice' | 'avoid' | 'normal' | 'unset';
export type GrammarChoice = Exclude<GrammarState, 'unset'>;
// How far a point's grammar card has come (server collection.py, read_grammar_cards). A point with a card isn't the
// owner's to set: once it's started, only the card decides. Null with no card, absent from a server older than it.
export type GrammarCardStage = 'new' | 'learning' | 'settled';
// What `setGrammar` takes: a choice, or 'unset' to take it back so a point with a grammar card follows the card again.
export type GrammarSetting = GrammarState;

// How often a point came up in texts read to the end. Absent from a server older than it.
export type GrammarSeen = { texts: number; uses: number; last: string | null };

// A grammar point's page (docs/grammar.md, step 4): its choice, how often it came up, its language's
// choices (for the related points), and lines using it from texts read, the latest first.
// A grammar drill's questions (docs/grammar.md, step 5): a line read with the point's words to name
// ("which", choices are point ids), or a sentence with a gap for the point ("gap").
export type DrillQuestion = DrillQuestionIn;
// `missing`: points that got no question. `writing`: whether the server writes more (it has Claude).
export type DrillSet = { questions: DrillQuestion[]; missing: string[]; writing: boolean };

export type GrammarExample = { text_id: number; title: string; line: string; english: string; words: string[] };
export type GrammarPointPage = {
  id: string;
  state: GrammarState;
  seen: GrammarSeen;
  choices: Record<string, GrammarState>;
  /** Know it only by the catalog's default, not the owner's choice, so not drilled on a schedule. Absent from a server older than it. */
  default?: boolean;
  /** The point has a grammar card, which sets Practice and Know it. Absent from a server older than it. */
  has_card?: boolean;
  /** How many points may be practiced at once. Absent from a server older than it. */
  max_practice?: number;
  examples: GrammarExample[];
};

// Your topics (server/reader topics.py): a grammar page Claude writes for a topic the catalog doesn't have.
// `status`: writing while the server works on it (poll for it), ready, or failed for a page never written.
// `note` is a plain message when the last try failed (a failed rewrite keeps the old page, still ready).
// `explanation` is the catalog's format (paragraphs split by a blank line, `**words in the language**`); each
// example's `words` are the parts of its line that show the structure.
export type TopicStatus = 'writing' | 'ready' | 'failed';
export type TopicExample = { line: string; english: string; words: string[] };
export type GrammarTopic = {
  id: number;
  language: Language;
  title: string;
  status: TopicStatus;
  note: string | null;
  lead: string;
  explanation: string;
  examples: TopicExample[];
  created_at: string;
};
export type GrammarTopicRow = { id: number; title: string; status: TopicStatus; created_at: string };

// `jlpt`: the JLPT level a Japanese point is taught at, 5 for N5 (the easiest) up to 1 for N1; other languages have none.
// `has_card`: the point has a grammar card, which sets Practice and Know it; missing from a server older than it.
export type GrammarPoint = { id: string; name: string; note: string; example: string; state: GrammarState; seen?: GrammarSeen; jlpt?: number; has_card?: boolean; card?: GrammarCardStage | null };

// `least`: the known points the next texts are asked to work in, least seen first.
// `stretch`: how many times a text may use grammar not set (1 to 4), and the easiest point not yet
// practiced or known, to suggest when that goes up; missing from a server older than the Grammar dial.
export type GrammarStretch = { uses: number; next: { id: string; name: string } | null };
// `follows_cards`: a course language whose deck has grammar cards, so each point follows its card
// (settled is Know it, being learned is Practice) and a choice made here holds until the card moves
// on; missing from a server older than it.
export type GrammarList = { max_practice: number; points: GrammarPoint[]; least?: string[]; stretch?: GrammarStretch; follows_cards?: boolean };

// A grammar point's lesson (the server's grammar_lessons.py): example lines Claude wrote from the
// known words, each with its recording's key for `situationAudio` (null when it couldn't be recorded).
// While `writing`, ask again; `failed` comes with a `note` to show, and so can `ready` when a rewrite failed.
export type GrammarLessonExample = { line: string; english: string; words: string[]; audio: string | null };
export type GrammarLesson = { status: 'writing' | 'ready' | 'failed'; note: string; examples: GrammarLessonExample[] };

// An automatic grammar swap (the server's rotation.py), for the shelf's notice: `graduated` moved to
// Know it after `texts` texts read over `days` study days and `drill_right` of the latest
// `drill_asked` practice answers right; `started` took its place (null when none was left).
// A point the app's catalog doesn't have comes back null.
export type GrammarRotationPoint = { id: string; name: string };
export type GrammarRotation = {
  id: number;
  language: Language;
  graduated: GrammarRotationPoint | null;
  started: GrammarRotationPoint | null;
  texts: number;
  days: number;
  drill_right: number;
  drill_asked: number;
  at: string;
};

// A grammar point a text marks: written to practice or avoid, a known one worked in for review,
// or one never marked that turned up.
export type TextGrammarRole = 'practice' | 'avoid' | 'review' | 'unset';
export type TextGrammar = { id: string; name: string; note: string; example: string; role: TextGrammarRole; card?: GrammarCardStage | null };

// What a form chip's sheet shows (server/reader/.../data/forms/<language>.json): what the form means, a
// table of endings or patterns (`rows` have a cell for each of `head`), and examples. `*asterisks*`
// mark the part to highlight, an ending (reader/formPrimer.ts splits them).
export type FormPrimer = {
  id: string;
  name: string;
  summary: string;
  table: { head: string[]; rows: string[][] } | null;
  examples: { text: string; english: string }[];
};

// The languages texts are written in. Topics are shared; the rest is per language.
export type Language = 'th' | 'es' | 'de' | 'fr' | 'ru' | 'el' | 'pl' | 'nb' | 'ja' | 'en';

/**
 * A language with no voices, so its texts are read and never heard (the server's `Language.speaks`).
 * Kept out of `Language` so nothing that lists the languages for voices, Practice or lessons picks it up.
 */
export type GlossOnlyLanguage = 'tok';
/** Every language a text is written in or a card's example sentence is glossed in. */
export type GlossLanguage = Language | GlossOnlyLanguage;

// Every language but Thai counts this many of its most common words as known, as well as its deck.
/** How a language is handled by the daily reading tasks: a task every day, taking turns with the others, or none. */
export type DailyTaskMode = 'daily' | 'rotate' | 'off';

export type CommonCount = 0 | 250 | 500 | 1000 | 2000 | 3000 | 5000 | 10000;

// A and B are a dialogue's two speakers; N is a story's narrator. `paragraph`: this line opens a
// paragraph of a story (missing from a server older than paragraphs).
// `register`: how the text was written to be said (casual, formal...); '' for a text written before the
// server was asked, and missing from a server older than that.
export type TextLine = { speaker: 'A' | 'B' | 'N'; english: string; words: Word[]; audio: boolean; paragraph?: boolean; register?: Register | '' };

// How a line is said by a native speaker in its situation.
export type Register = 'casual' | 'neutral' | 'formal' | 'slang';

// Claude's check of the owner's own writing (server/reader production.py): their way of saying a
// Sentences prompt or a cram's line, or a sentence pattern of their own. `corrected` is theirs with only
// the mistakes fixed, and theirs as written when it's right. Never kept, never graded.
export type WritingVerdict = 'right' | 'almost' | 'wrong';
// `hints` say where each mistake is and what kind, never the fix: shown before the correction, for another try (absent from an older server).
// `mistake`: what kind it was, when the correction was kept (a Sentences attempt's first check, `keep`).
export type WritingCheck = { verdict: WritingVerdict; corrected: string; english: string; notes: string[]; hints?: string[]; mistake?: LineMistake; /* the correction kept for it (`notAMistake`) */ correction?: number };
export type WritingRequest =
  // `keep`: a Sentences attempt's first check, whose correction is kept in Mistakes.
  | { kind: 'translate'; language: Language; attempt: string; english: string; reference: string; keep?: boolean }
  // A sentence pattern with ___ where a word goes (New frame): `meaning` names the kinds of word that fill it.
  | { kind: 'frame'; language: Language; attempt: string; english: string; meaning: string };
// A native speaker's recording of a word, found on Wikimedia Commons (server/reader routes/native.py).
export type NativeRecordingFound = Schemas['NativeRecordingOut'];
export type NativeFind = Schemas['NativeFindOut'];
export type VideoPreview = Schemas['VideoPreviewOut'];
export type PodcastShow = Schemas['ShowOut'];
export type PodcastEpisodes = Schemas['EpisodesOut'];
export type PodcastEpisode = PodcastEpisodes['episodes'][number];
export type PodcastPreview = Schemas['PodcastPreviewOut'];
/** How much of each episode the deck knows, for a show's list (null: it can't be scored). */
export type EpisodesKnown = Schemas['KnownListOut'];
export type PodcastFollow = Schemas['FollowOut'];
/** A YouTube channel or playlist followed (docs/read-and-listen/architecture.md, "Following channels and playlists"). */
export type VideoFollow = Schemas['VideoFollowOut'];
export type VideoFollowKind = VideoFollow['kind'];
/** Automatic preparing: the month's limit, what's spent, and which shows, channels and playlists prepare new ones ("Preparing automatically"). */
export type AutoPrepare = Schemas['AutoOut'];
/** Episodes and videos automatic preparing finished in the last two weeks (the inbox says which are new). */
export type AutoPreparedTexts = Schemas['AutoRecentOut'];
export type AutoSourceKind = AutoPrepare['sources'][number]['kind'];
export type Level = Schemas['LevelOut'];
/** How fast the latest texts were read, and the questions right by ear week by week (`GET /api/ability`, Your level). */
export type Ability = Schemas['AbilityOut'];
// The writing journal (server/reader journal.py): an entry checked by Claude sentence by sentence and kept on
// the server. A mistake's `kind` is a grammar point's id or a general kind ("case", "word_order"); `case` and
// `governor` say which case a case ending should be and the word that decides it. Never graded.
export type JournalEntry = Schemas['JournalEntryOut'];
export type JournalCheck = Schemas['JournalCheckOut'];
export type JournalSentence = Schemas['JournalSentenceOut'];
export type JournalMistake = Schemas['JournalMistakeOut'];
export type JournalHome = Schemas['JournalHomeOut'];
export type JournalKind = Schemas['JournalKindOut'];
export type JournalCheckRequest = Schemas['JournalCheckIn'];
// A sentence to say (server/reader sentences.py), built around a word reviewed today or still young.
// `grammar`: the grammar point set to Practice that the sentence uses, when it uses one (absent from an older server).
export type SentencePrompt = { id: number; word: string; meaning: string; sentence: string; english: string; reviewed_today: boolean; grammar?: { id: string; name: string } | null };

// Why a round of sentences came back empty (server/reader sentences.wait_reason): Claude is writing them, the day's
// calls are used up, the language has no words to write about yet, or the server has no Claude key. Null with sentences.
export type SentenceWait = 'writing' | 'capped' | 'no_words' | 'no_key';

// Situations (server/reader situations.py): a scene talked through with Claude. The app holds the conversation
// and sends it with each turn; the server keeps only the lines that needed a fix (`Correction`). `roles` come with the first turn and go back with every
// one after it.
export type SituationRoles = { you: string; them: string; name: string; gender: 'male' | 'female'; /* theirs beside the learner's; '' or missing when the scene doesn't say, or from an older server */ age?: '' | 'older' | 'same' | 'younger' };
export type SituationLine = { speaker: 'them' | 'you'; text: string; /* one of theirs that asked the learner to say the line before it again */ repeat?: boolean; /* one of theirs that was typed, not said, so its spelling is their own */ typed?: boolean; /* the thing in a picture (picture/things.ts) the learner showed them or pointed at with it */ about?: string; /* at the bar, whose glass it's in, when that's what was pointed at */ glass?: 'learner' | 'stranger' | 'friend'; /* at the bar (picture/meeting.ts), one of the friend's, who comes over later, or the waiter's */ friend?: boolean; waiter?: boolean };
// `focus`: a grammar topic the scene practices (Your topics), so the other person uses it and the feedback comments on it.
export type SituationFocus = { title: string; lead: string };
export type SituationConversation = { language: Language; scene: string; roles: SituationRoles | null; lines: SituationLine[]; focus?: SituationFocus; /* words from a cram being rehearsed, each "word (meaning)", for the other person to work in */ words?: string[]; /* how casual or formal the other person's lines are; the server's Settings register when left out */ register?: RegisterLevel; /* 'tutor': the other person is the learner's own tutor in a lesson; 'friend': Just talk, a friend catching up, its roles set from the first turn; left out, whoever the scene calls for */ partner?: 'tutor' | 'friend'; /* Just talk: what the friend remembers about the learner, and whether the feedback says what to remember next */ memory?: string[]; remember?: boolean; /* and the evening at the bar the learner calls to tell them about (reader/picture/tellFriend.ts) */ last_night?: Schemas['SituationLastNight']; /* corrections brought back in this conversation, by id (`Correction`) */ earlier?: number[]; /* and a word the learner was missing (reader/missingWord.ts); with the feedback, which corrections were looked up during it and which were checked off */ missing?: Schemas['SituationMissing']; looked_up?: number[]; checked_off?: number[]; /* with the feedback: the conversation goes on afterwards (reader/carryOn.ts) */ partway?: boolean; /* what the learner prepared (a cram's talking points, labeled lines), for the tutor to steer by */ prepared?: string[]; /* Thai only: the learner's polite ending, so their own lines are judged as a man's or a woman's */ particle?: 'khrap' | 'kha'; /* a scene done before, with the same person and one thing different: how it went last time (the first turn only), the earlier differences, and this time's once the first turn has said it */ again?: { last: SituationLine[]; before: string[]; changed: string }; /* where a learner who speaks first is and why, as `situationSetup` told them */ opening?: string; /* the learner's lines before this one were checked in an earlier try, or before the conversation was carried on */ check_from?: number; /* a game with a picture (reader/picture/games.ts): only what the friend may know, and with the feedback, what it shows and what the learner could have said */ picture?: Schemas['SituationPicture'] };
// One of their lines: its words split and glossed as a text's are, the words that count as unknown, whether it
// ends the scene, and its recording's key (null without one).
export type SituationTurn = { line: string; english: string; words: Word[]; unknown: string[]; done: boolean; /* they asked the learner to say the last line again: they couldn't make out what it meant */ repeat?: boolean; /* the learner's line this answers, with the capitals their phone put mid-sentence lowered; absent when it had none, and from an older server */ your_line?: string; audio: string | null; /* null when not recorded: Azure's voices are off, or it failed */ roles?: SituationRoles; /* what is different this time, with the first turn of a scene done again */ changed?: string; /* a game with a picture: what this line did in it (reader/picture), and which game it is; absent from a server that doesn't know it */ draw?: Change[]; /* or at a stall, what it did there (picture/selling.ts) */ did?: Did; /* the same at the bar (picture/meeting.ts), which comes as `did` too and is read into this */ met?: Met; /* and in a lesson, what the learner's line was (picture/lesson.ts) */ judged?: Judged; /* in a role-play with the tutor, what the learner's line got done (picture/play.ts), and back at her table the words of the line on her notepad */ played?: Played; pad?: Word[]; /* and in a drill with them, what the line did, and which round she's asking (picture/drill.ts) */ drilled?: Drilled; /* the Azure voice of whoever said it, a person's own (server/reader character_voices.py); from an older server, a slot of the language's, and only at the bar */ voice?: string; game?: string; /* which of the corrections brought back the learner's line has just said right, and whether it had the word they were missing: only with some to try, and not from an older server */ used?: number[]; used_word?: boolean };
/** A past conversation as the server keeps it (reader/conversationCopies.ts). */
export type ConversationCopy = Schemas['ConversationIn'];
/** Who is who and why the learner is there, for a scene the learner starts. */
export type SituationSetup = Omit<Schemas['SetupOut'], 'roles'> & { roles: SituationRoles };
/** A phrase picked in a finished conversation, with all of it (reader/saidPhrase.ts). */
export type SituationPhrase = Omit<Schemas['SituationPhraseIn'], 'simple' | 'in_language'>;
/** A line corrected in Situations, Sentences, One-minute talk or a Replying card and not said right since (server/reader corrections.py), which the next scene brings back. */
export type Correction = Omit<Schemas['CorrectionOut'], 'times' | 'right' | 'case' | 'english'> & /* missing from an older server */ Partial<Pick<Schemas['CorrectionOut'], 'times' | 'right' | 'case' | 'english'>>;
/** How one brought back went: said right, missed again, or never needed. */
export type EarlierOutcome = {
  id: number; outcome: 'right' | 'missed' | 'unused';
  /** On how many days it's been said right, of the `of` that fix it. Missing from an older server, as are the rest. */
  right?: number; of?: number;
  /** In how many days it comes back: 0 for the next conversation, null when it's fixed or others go first. */
  days?: number | null;
  /** For one missed again, the correction of the line that shows it. */
  by?: number | null;
  /** Said right, after looking up how during the conversation: not counted as a day. */
  looked_up?: boolean;
};
/** What a corrected line's mistake was, named as the journal's are (`JournalMistake`). */
export type LineMistake = Pick<JournalMistake, 'kind' | 'name' | 'case' | 'governor'>;
export type SituationFeedback = {
  lines: {
    index: number; verdict: WritingVerdict; corrected: string; note: string;
    /** What Claude took the line to say, in the language's script: set only for a line written in Latin letters (romanization), '' otherwise. Missing from an older server. */
    heard?: string;
    /** The English of what the line says as Claude read it, even when it was wrong; '' when none came back. Missing from an older server. */
    meant?: string;
    /** The English of `corrected`, so the owner can tell whether it's what they were trying to say; '' for a right line. Missing from an older server. */
    corrected_english?: string;
    /** Words the phone probably wrote down wrong, not said wrong (core/misheard.ts). Missing from an older server, and a conversation kept from before. */
    misheard?: Misheard[];
    /** Nothing was wrong with the line but those, so it counts as right (`lineRight`). */
    only_misheard?: boolean;
    /** Words the correction needed that the learner didn't have, to add from under the line. Missing with none, and from an older server. */
    new_words?: { word: string; english: string }[];
    /** What kind of mistake it had, null for a right line; missing from an older server. */
    mistake?: LineMistake | null;
    /** The correction kept for it, to say it was no mistake (`notAMistake`); missing when none was kept, or from an older server. */
    correction?: number;
    /** The learner said it was no mistake: it counts as right (`lineRight`, notMistake.ts). */
    dismissed?: boolean;
  }[];
  words: { word: string; english: string; why: 'asked' | 'heard' }[];
  /** Whether the way the learner spoke to the other person (tú or usted, say) would be fine in real life; missing with nothing to say, or from an older server. */
  address?: string;
  /** How each correction brought back in this conversation went (`earlier`); missing from an older server, or with none. */
  earlier?: EarlierOutcome[];
  /** How many of these lines were kept in Mistakes; missing from an older server. */
  kept?: number;
  /** Just talk with its memory on: what the friend will remember from this conversation, each a sentence to the learner. */
  remember?: string[];
  /** A game with a picture: how to say each thing the learner could have said, in the order it was sent (`picture.off`); '' for one Claude gave nothing for. */
  said?: string[];
  /** What each thing in the picture that the learner asked the name of is called (`about`), in the order they asked; missing from an older server. */
  called?: { thing: string; word: string }[];
  /** At a stall: a line said pointing at something, by its index, as it goes with the thing's name in it. */
  named?: { index: number; line: string }[];
  /** At the bar: something the person met understood that isn't what the learner meant, by its number in what was sent (`picture.shows`), with both words and their English. */
  mixed?: { number: number; heard: string; heard_english: string; meant: string; meant_english: string }[];
};


// A dialogue between two speakers, or a short story told by a narrator.
export type Form = 'dialogue' | 'story';

// Which model writes a text: Sonnet is the default, Haiku costs about a twentieth as much.
export type TextModel = 'claude-sonnet-5-6' | 'claude-haiku-5-5';

// One thing worth knowing about a line: the part of it, and what to know.
export type ExplainPoint = { phrase: string; note: string };
/** Why a word has the form it has in its line (the form quiz's Explain): a few short parts the sheet draws, not paragraphs. */
export type FormExplanation = {
  /** The word of the line that decides the form, as written there, or '' when no single word does. */
  deciding: string;
  /** One sentence on what that word does to the hidden one. */
  rule: string;
  /** The change as before and after (the first is the dictionary form and the form in the line), at most two. */
  changes: { before: string; after: string }[];
  /** One sentence on telling this form from the one it's confused with, or ''. */
  tip: string;
};
/** A phrase selected in a line, explained: what it means there, and what to know about its parts. */
export type PhraseExplanation = {
  meaning: string;
  /** A word-for-word rendering, only when it differs from `meaning`. Absent from an answer kept before it existed. */
  literal?: string;
  /** How formal the phrase is, and one sentence on where it fits. '' when the model wasn't sure; absent from an answer kept before it existed. */
  register?: Register | '';
  register_note?: string;
  points: ExplainPoint[];
};

// A grammar point found in an explained line, with the owner's choice as it stands (docs/grammar.md, step 3).
export type LineGrammar = { id: string; name: string; note: string; example: string; state: GrammarState; card?: GrammarCardStage | null };

// One thing the reader can pick to happen in a story's next episode: written like a line (its
// words come segmented), with its English beside it.
export type TextChoice = { english: string; words: Word[] };

// A question about what happens in a text, for the check after reading (reader/check.ts), written by
// Claude with the text: in the text's language with its English, the line that answers it (from 0),
// and the index of the right choice.
export type TextQuestion = {
  line: number;
  question: string;
  english: string;
  choices: { text: string; english: string }[];
  answer: number;
};

// The YouTube video a text was made from (server/reader video.py): its id, its channel, and whether its
// subtitles were YouTube's automatic ones. `seconds` is how long it is, missing from a server older than it.
// The reader's copy adds each line's start and end, in ms.
export type VideoRef = { id: string; channel: string; generated: boolean; seconds?: number };
// The podcast episode a text was made from (server/reader podcast.py): its show and artwork, and how long it is
// (missing from a server older than it). The reader's copy adds the episode's audio and each line's start and end, in ms.
export type PodcastRef = { show: string; artwork: string; seconds?: number };

export type ReaderText = {
  id: number;
  topicId: number;
  title: string;
  title_english?: string; // '' for a text from before it was written; missing from an older server
  coverage: number;
  stretch: string[];
  roles: Partial<Record<'A' | 'B', string>>; // who each speaker is; empty for older texts and stories
  // Each speaker's drawn character and gender (reader/characters.ts); missing from a server older
  // than characters, and empty for older texts and stories, which show the A and B badges.
  characters?: Partial<Record<'A' | 'B', string>>;
  genders?: Partial<Record<'A' | 'B', string>>;
  form: Form;
  language: GlossLanguage;
  grammar: TextGrammar[];
  lines: TextLine[];
  // Missing from a server older than the shelf: the topic (a story's name for an episode), whether
  // why it's on the shelf, and a story episode's number (0 otherwise).
  topic?: string;
  reason?: ShelfReason;
  episode?: number;
  // Which story an episode is from; null for any other text, and missing from a server older than
  // several stories running at once.
  story_id?: number | null;
  /** A text made from a video's subtitles: the video, and each line's [start, end] in ms. Missing for any other text. */
  video?: VideoRef & { times: [number, number][] };
  /** Present while a video or an episode is being translated again: how many of its lines have their new English. Missing from a server older than this. */
  retranslating?: { done: number; total: number };
  /** About what transcribing an episode again would cost, with translating it (Transcribe again). Missing where nothing would be gained, and from a server older than this. */
  transcribe_again_usd?: number;
  /** True while Azure is transcribing the episode again. */
  transcribing_again?: boolean;
  /** Why it last failed, until it's tried again. */
  transcribe_error?: string;
  /** A text made from a podcast episode's transcript: the episode, and each line's [start, end] in ms. Missing for any other text. */
  /** `feed` and `guid` say which episode it is (Up Next's places match it to the show's list); missing from a server older than them. */
  podcast?: PodcastRef & { audio: string; times: [number, number][]; feed?: string; guid?: string };
  // A story episode's options for what happens next, and the index of the one picked (null until
  // one is). Missing from a server older than story choices, and empty for any other text.
  choices?: TextChoice[];
  chosen?: number | null;
  // A story episode's "Last time": what happened in the episode before it, shown above the text.
  // Missing for a first episode, any other text, and a server older than this.
  last_time?: { recap: string; line: RecapLine | null };
  // The series' recaps before this episode and the days since an episode was last finished, for the Welcome back recap. Missing for a text that isn't a later episode and from a server older than it.
  so_far?: SoFar;
  // X-Ray: the series' characters as of this episode. Missing for a text that isn't an episode and from a server older than X-Ray.
  xray?: StoryCharacter[];
  // Questions about what happens, for the check after reading. Missing from a server older than
  // them, and empty for a text written before them or whose questions couldn't be written.
  questions?: TextQuestion[];
};

// Why a text is on the shelf: a topic typed in or a surprise ('asked'), the ongoing story, or a
// text the learner pasted in ('own', server/reader own_text.py). 'due', 'liked' and 'new' are from
// when the shelf wrote ahead on its own, and are no longer written. '' for texts from before the shelf.
// 'ear': an easy text to listen to first (byEar.ts), which the plan opens and the shelf never lists.
export type ShelfReason = 'due' | 'liked' | 'new' | 'asked' | 'story' | 'own' | 'ear' | '';

// A text waiting on the shelf, as its card shows it; its words come with api.text(id).
export type ShelfText = {
  id: number;
  title: string;
  /** The title in English; missing from a server older than it and for a text written before it. */
  title_english?: string;
  topic: string;
  topic_id: number;
  form: Form;
  lines: number;
  stretch: string[];
  // The practice words as the reader draws them, to open their popovers, in the order of `stretch`.
  // Only on a story's next episode, and missing from a server older than it.
  practice?: Word[];
  reason: ShelfReason;
  coverage: number;
  episode: number;
  /** The model that wrote it; missing from a server older than the choice. */
  model?: string;
  /** When it was written, with its UTC offset; missing from a server older than the story card's date. */
  created_at?: string | null;
  /** A text made from a video's subtitles, which opens on Watch; missing for any other text. */
  video?: VideoRef;
  /** A text made from a podcast episode's transcript, which opens on Watch too; missing for any other text. Its audio, feed and guid let Up Next play it; missing from a server older than them. */
  podcast?: PodcastRef & { audio?: string; feed?: string; guid?: string };
};

// A series' "Story so far": one English sentence per episode told, oldest first, and the whole days since the learner last finished an episode (null when none was), and the characters as of the episode before the one it's shown for.
export type SoFar = { recaps: { episode: number; recap: string }[]; away_days: number | null; characters: StoryCharacter[] };

// A story episode's recap in its own language: words like a line's, and the line's English.
export type RecapLine = { english: string; words: Word[] };

// The current language's ongoing story: how many episodes are read, what happened last time,
// and the next episode once it's written. `failed` says why the last episode couldn't be written.
export type ShelfStory = {
  id: number;
  title: string;
  about: string;
  read: number;
  // Where the episode the card shows falls in its season, and how long a season is. Missing from
  // a server older than seasons.
  season?: number;
  season_episode?: number;
  season_length?: number;
  last_recap: string;
  // The same in the story's language, as words to tap, with that line's English. Null for an
  // episode written before it was asked for, and missing from a server older than it.
  last_recap_line?: RecapLine | null;
  // Every earlier recap, for the series page's Story so far. Null on the Stories list's rows, and missing from a server older than it.
  so_far?: SoFar | null;
  // X-Ray: the characters as of the last episode read. Missing from a server older than X-Ray.
  xray?: StoryCharacter[];
  next: ShelfText | null;
  writing: boolean;
  /** Where the episode being written has got to. Missing from a server older than stages. */
  stage?: TextStage | null;
  failed: string | null;
};

export type Shelf = {
  language: GlossLanguage;
  languages: { code: GlossLanguage; name: string; ready: number }[];
  texts: ShelfText[];
  /** The learner's own pasted texts, a row of their own, oldest first; missing from a server older than them. */
  own?: ShelfText[];
  // Shelf texts being written now (a typed topic shows here until it's ready), and pasted texts
  // being translated and recorded (reason 'own', its title as the topic).
  writing: { topic: string; reason: ShelfReason; form: Form; stage?: TextStage | null; /** For a video's or an episode's text, which: it shows on Listen. Missing from a server older than it. */ watch?: 'video' | 'podcast' | null }[];
  story: ShelfStory | null;
};

// A story in the Stories list: as the banner has it, without the recap and practice words (which
// one story's own page has), and whether it's running (else ended) and the one pinned to the top.
export type StoryListItem = ShelfStory & { running: boolean; pinned: boolean };

// 'topic': the model picks stretch words that suit the topic from a list of newer words and words
// reviewed today (never one due today and not reviewed yet).
// 'any': it's given words from that list at random and has to fit them in.
export type StretchWords = 'topic' | 'any';

// How many lines a dialogue has: short, medium or long.
export type Length = 6 | 8 | 12;

// A speaker is a man or a woman, as each text says, and is read in a voice of that gender
// (voiceSlots.ts). A dialogue between two men (or two women) uses the second voice of that gender
// for its second speaker; a story's narrator is read in the man's voice.
export type VoiceSlot = 'male' | 'male2' | 'female' | 'female2';

// The Azure voice for each slot.
export type Speakers = Record<VoiceSlot, string>;

// `decks`: the deck each language's words come from (the default when none was chosen).
// `voices`: each language's Azure voices by gender (the defaults when none were chosen). A server
// older than voices by gender sends {A, B} instead, which hasVoiceSlots tells apart.
// `common`: how many of each language's most common words count as known (not Thai: deck only);
// missing from a server older than the setting.
// The vocabulary check's questions for a language (reader/vocabCheck.ts). "preparing": the server is
// writing them, ask again in a few seconds.
export type VocabBank = {
  state: 'ready' | 'preparing' | 'failed' | 'unavailable';
  items: { word: string; rank: number; meaning: string; wrong: string[]; /** Japanese: the kana to say in place of the kanji. */ reading?: string }[];
};

// A kind of story character, and the voice and pitch (a percent change) a story gives the first
// one of that kind (reader/storyCast.ts).
export type CastKind = 'man' | 'woman' | 'boy' | 'girl' | 'elder_man' | 'elder_woman';
export type CastVoice = { voice: string; pitch: number };

export type Settings = {
  stretch_words: StretchWords; lines: Length; form: Form; language: GlossLanguage;
  decks: Record<Language, string>; voices: Record<Language, Speakers>;
  /** The deck of each language without voices, apart from `decks` so a feature that walks every language's deck never sees one; missing from a server older than Toki Pona. */
  glossOnlyDecks?: Partial<Record<GlossOnlyLanguage, string>>;
  common?: Partial<Record<Language, CommonCount>>;
  /** How each language is handled by the daily reading tasks other apps show (dailyTasks.ts); missing from a server older than the setting. */
  daily_tasks?: Partial<Record<GlossLanguage, DailyTaskMode>>;
  /** How many rotating languages get a task a day (1 to 10). */
  daily_rotate_count?: number;
  /** Each language's story characters' voices (the defaults where none were chosen); missing from a server older than story voices. */
  cast?: Partial<Record<Language, Record<CastKind, CastVoice>>>;
  /** How casual or formal the text Claude writes sounds, where a cram or scene doesn't choose its own (registerLevel.ts); missing from a server older than the setting. */
  register?: RegisterLevel;
  /** Whether each language's texts and series are offered a leech to work in (the server's stretch.py); missing from a server older than the setting. */
  leech_words?: Partial<Record<GlossLanguage, boolean>>;
  /** The most automatic preparing may spend in a month, in dollars (autoPrepare.ts); missing from a server older than the setting. */
  auto_prepare_usd?: number;
};

/** The settings as the server sends them: `decks` holds every language, gloss-only ones included. */
type ServerSettings = Omit<Settings, 'decks' | 'glossOnlyDecks'> & { decks?: Record<string, string> };

/**
 * The language shown in place of one this build doesn't know (`isKnownLanguage`): Thai, as the
 * server does for a language it hides from an older app (server/reader languages.HIDDEN_LANGUAGES).
 */
export const FALLBACK_LANGUAGE: Language = 'th';

/**
 * The server's settings with each gloss-only language's deck moved out of `decks` (`splitDecks`),
 * and every language this build doesn't know left out (`isKnownLanguage`), the reader's own
 * language read as `FALLBACK_LANGUAGE`. A server older than the deck setting sends no `decks`, and
 * gets none.
 */
export function settingsFromServer(raw: ServerSettings): Settings {
  const known = {
    ...raw,
    language: isKnownLanguage(raw.language) ? raw.language : FALLBACK_LANGUAGE,
    ...(raw.voices ? { voices: knownLanguagesOf(raw.voices) } : {}),
    ...(raw.common ? { common: knownLanguagesOf(raw.common) } : {}),
    ...(raw.daily_tasks ? { daily_tasks: knownLanguagesOf(raw.daily_tasks) } : {}),
    ...(raw.cast ? { cast: knownLanguagesOf(raw.cast) } : {}),
    ...(raw.leech_words ? { leech_words: knownLanguagesOf(raw.leech_words) } : {}),
  };
  return (raw.decks ? { ...known, ...splitDecks(knownLanguagesOf(raw.decks)) } : known) as Settings;
}

/** The shelf without the languages this build doesn't know in its language menu (`isKnownLanguage`). */
export function shelfFromServer(raw: Shelf): Shelf {
  return { ...raw, languages: raw.languages.filter((l) => isKnownLanguage(l.code)) };
}

// A change to the settings. A deck or voice named '' goes back to the default, and so does a
// story character's voice set to null.
export type SettingsChange = Partial<Omit<Settings, 'decks' | 'voices' | 'common' | 'cast' | 'leech_words'>> & {
  decks?: Partial<Record<GlossLanguage, string>>;
  voices?: Partial<Record<Language, Partial<Speakers>>>;
  common?: Partial<Record<Language, CommonCount>>;
  cast?: Partial<Record<Language, Partial<Record<CastKind, CastVoice | null>>>>;
  leech_words?: Partial<Record<GlossLanguage, boolean>>;
};

// One of Azure's voices, as the server lists them.
export type AzureVoice = { voice: string; locale: string; name: string; gender?: string; language?: string };

export type Rating = 'too_easy' | 'about_right' | 'too_hard';

// How many words outside the deck new texts have: 93%, 95% or 97% known words.
export type DifficultyLevel = 'harder' | 'standard' | 'easier';

// Finished texts over the last `days` days (what the Milestone 1 exit check reads), and the
// difficulty new texts are written at.
// Time spent in each language over the last `days` (server store.input_time), most first: texts read, texts played with
// their words hidden, and lessons played to the end. It only reports.
export type InputTime = { days: number; languages: { language: GlossLanguage; reading_seconds: number; listening_seconds: number; last_read_at: string | null }[] };

// A line from a text read that uses a card's word (server reading_lines.py), for the card's answer side.
/** `word`: the word as the line has it, to mark there; missing from a server older than it. */
export type ReadingLine = { text_id: number; title: string; line: string; english: string; word?: string };

export type Progress = {
  days: number;
  finished: number;
  median_coverage: number | null;
  // The check after reading, over the finished texts it was taken with. Missing from a server older than it.
  check?: { texts: number; right: number; asked: number };
  // `story_stretch`: a story's practice words; missing from a server older than it.
  next: { floor: number; stretch: number; story_stretch?: number };
};

// A topic idea not yet added. `fit` is the share of its key words the deck knows.
export type Suggestion = Schemas['SuggestionOut'];

// Words to add to a language's deck when its new cards run low (server/reader's word_suggestions.py):
// from texts read, and the common words the deck lacks, each best first. Nothing here adds a note.
export type WordSuggestion = Schemas['WordSuggestionOut'];
export type WordSuggestions = Schemas['WordSuggestionsOut'];
/** A cram's themes (server cram_themes.py), what's asked for them and one of them. */
export type CramThemes = Schemas['ThemesOut'];
export type SensesRequest = Schemas['SensesIn'];
export type SensesAnswer = Schemas['SensesOut'];
export type CramThemesRequest = Schemas['ThemesIn'];
/** What Suggest words sends: what the cram is for, what really happened, the learner's steer and the words to leave out (`cramWordsRequest`). */
export type CramWordsRequest = Schemas['WordsIn'];
/** What Suggest words sends in Phrases mode (`cramPhrasesRequest`). */
export type CramPhrasesRequest = Schemas['PhrasesIn'];
export type CramSayQuestionRequest = Schemas['QuestionIn'];
export type CramTheme = Schemas['ThemeOut'];

// An audio lesson (server lesson.py): asked for by a scene, then written and spoken in the background.
export type LessonState = 'making' | 'ready' | 'failed';
/** What a lesson being made is doing, in order (the server's LessonStage). */
export type LessonStage = 'writing' | 'recording' | 'joining';
export type AudioLesson = {
  id: number;
  language: Language;
  scene: string;
  title: string;
  state: LessonState;
  /** Where a lesson being made has got to. A server from before stages doesn't send it: that reads as the first. */
  stage?: LessonStage;
  /** Why a failed lesson failed, written for a person. */
  error: string;
  duration_ms: number;
  created_at: string;
  phrases: { text: string; english: string }[];
  dialogue: { speaker: 'A' | 'B'; text: string; english: string }[];
  /** Where the learner speaks, [start, end] in milliseconds (lessonWaits.ts). Null while the server is still finding them in a lesson made before they were kept; a server from before sends none. */
  pauses?: [number, number][] | null;
  /** What's said and the learner's turns, with their times (lessonScript.ts); null for a lesson made before transcripts were kept. */
  script?: unknown[] | null;  /** Played to its end at least once (a course unit's lesson row is then done); a server from before sends none. */
  heard?: boolean;
};

/** A review on offer (server lesson.build_review): phrases noted in earlier lessons, and which lessons they're from. */
export type LessonReview = { phrases: number; lessons: { title: string; count: number }[] };

// A text read to the end, to read or listen to again.
export type PastText = {
  id: number;
  topic: string;
  title: string;
  rating: Rating | null;
  read_at: string;
  coverage: number;
  form: Form;
  episode?: number; // a story episode's number; 0 or missing otherwise
  title_english?: string; // '' for a text from before it was written; missing from an older server
};

// A word marked unknown in a reading and not cleared since.
export type MarkedWord = {
  word: string;
  gloss: string | null;
  parts?: string | null; // as Word's
  lemma?: string | null; // the dictionary form, when it differs from the word (absent from a server older than it)
  status: 'known' | 'partial' | 'unknown';
  deck: boolean;
  wanikani?: boolean; // as Word's
  kanji?: Word['kanji']; // as Word's
  ipa?: string | null; // as Word's
  ipa_source?: Word['ipa_source']; // as Word's
  times: number;
  last_marked: string;
};

export type ReadingLog = {
  finished: boolean;
  words_glossed: string[];
  words_flagged: string[];
  audio_speed: number | null;
  listen_only: boolean;
  seconds: number;
  // Of `seconds`, how long was heard with the words hidden, before reading them. Missing when none was.
  listened_seconds?: number;
  // The check after reading, when it was taken: answers right, of those asked.
  check_right?: number;
  check_asked?: number;
  // A text's questions answered before its words showed (byEar.ts): right, of those asked.
  ear_right?: number;
  ear_asked?: number;
  // The meaning quiz on a tapped word: the words answered right and wrong (a record only).
  quiz_right?: string[];
  quiz_wrong?: string[];
};

// A word queued for Claude to fill in (src/reader/noteQueue.ts). `fields` is what it wrote, by Anki field
// name, once the word is `ready`; `error` says why a `failed` one failed.
export type QueuedNote = {
  id: number;
  language: GlossLanguage;
  deck: string;
  entry: string;
  meaning: string;
  state: 'waiting' | 'ready' | 'failed';
  fields: Record<string, string>;
  error: string;
  /** A failed word the server will try again by itself, so there's nothing for the owner to do yet. Absent from a server before it. */
  retrying?: boolean;
  /**
   * A failed word whose only refused part was its romanization: what Claude wrote for it, for the owner to use,
   * edit or have asked again (`hasDraft`). Null for any other word, absent from a server before it.
   */
  draft?: { romanization: string; transliteration: string } | null;
  /**
   * How the entry is really written, once it's ready, when it was typed the way it sounds (in Latin
   * letters, romanized loosely or misspelled); empty otherwise. Absent from a server before it.
   */
  spelling?: string;
  /** The other words a romanized or misspelled entry could be, for the owner to choose from. */
  alternatives?: { spelling: string; meaning: string }[];
  /** Where a word added from a text was heard (src/reader/heardLine.ts); null for one typed in, absent from a server before it. */
  heard?: QueuedHeard | null;
  /** Which sentence-frame slot a noun or verb fits ("place", "thing", "food", "activity", "action"), or "none"; empty when Claude didn't say, absent from a server before it. */
  category?: string;
  /** How a noun behaves in English ("count", "mass", "plural", "group", "name"), which tags its note; empty when Claude didn't say, absent from a server before it. */
  english_noun?: string;
  /** A Russian or Polish verb's aspect ("perfective" or "imperfective"), which tags its note; empty when Claude didn't say, absent from a server before it. */
  aspect?: string;
  /** The WaniKani subject a word handed off at Guru is (src/wanikani/production.ts); null for any other word, absent from a server before it. */
  wanikani_id?: number | null;
  /**
   * A WaniKani word's verdict once ready: "word" (worth its cards), "kanji" (only as an aid for its kanji: the
   * front card alone) or "no" (not worth a card, for the owner to confirm), and Claude's reason; empty for any other word.
   */
  keep?: '' | 'word' | 'kanji' | 'no';
  keep_reason?: string;
};

/**
 * Where a word added from a text was heard, as the note queue keeps it (server/reader store.QueuedHeard):
 * the note's Source, the text and line its clip is cut from (null for a line with none, a video's), and
 * its `source::` tag ('' for none).
 */
export type QueuedHeard = { source: string; text_id: number | null; line: number | null; tag: string };

/** A word sent to the note queue: the owner's own meaning ('' to leave it to Claude), where it was heard, and the WaniKani subject it was handed off from. */
export type QueueEntry = { entry: string; meaning: string; heard?: QueuedHeard; wanikani?: QueuedWaniKani };

/** A word handed off from WaniKani: its subject, and the fields WaniKani already gives, which win over Claude's (the server allows only those). */
export type QueuedWaniKani = { subject_id: number; given: Record<string, string> };

/** A book on the shelf: how many of its chapters are read, and the next one to read (null once all are). */
export type BookListItem = { id: number; title: string; author: string; chapters: number; read: number; next: number | null };
/** What opening a book's chapter gives and costs: read only (`read_usd`), or recorded too (`listen_usd`). */
export type ChapterPreview = Schemas['ChapterPreviewOut'];
/** A study week in a language (`GET /api/week`, the weekly review): time read, heard and spoken, and the grammar points and journal kinds missed most. */
export type WeekSummary = Schemas['WeekOut'];
/** Time spent speaking (`POST /api/speaking`): a Situations conversation, an audio lesson's turns, or a One-minute talk. `key` is its own id, so one sent twice is kept once. */
export type SpeakingLog = Schemas['SpeakingIn'];
/** Time a video or a podcast episode played (`POST /api/heard-media`), which counts as listening. `key` is its own id, so one sent twice is kept once. */
export type HeardLog = Schemas['HeardMediaIn'];
/** A One-minute talk's words, and at most two things to fix (`POST /api/talk`, talk.ts). */
export type TalkCheck = Schemas['TalkOut'];
/** The easy text waiting to be listened to in a language (`POST /api/ear-text`). */
export type EarText = Schemas['EarTextOut'];
/** Something gone wrong on the phone, as sent to the server (missSync.ts): `answeredAt` is when, as the phone has it. */
export type MissRecord = { key: string; language: Language; source: 'card' | 'forms'; reason: string; answeredAt: string };
/** A chapter not opened yet, being made into texts, ready to read, or read to the end. */
export type ChapterState = 'new' | 'making' | 'ready' | 'read';
/**
 * A book's chapters, each with how much of it the deck knows now (null while the server has no word list), its
 * reading time, its state, and the text to open it on (null until it's opened).
 */
export type BookDetail = {
  id: number;
  title: string;
  author: string;
  language: GlossLanguage;
  chapters: { index: number; title: string; characters: number | null; coverage: number | null; minutes: number | null; state: ChapterState; text_id: number | null; unread: number[] }[];
};

/** A word for a meaning typed in English (Quick add's "Don't know the word?"). */
export type FoundWord = Schemas['FoundWordOut'];

// `available` is false when the server has no Claude key, so nothing can be queued.
export type NoteQueue = { available: boolean; items: QueuedNote[] };

export class ApiError extends Refusal {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** A server from before role-plays has no places to go (routes/role_plays.py), and one from before drills no rounds (routes/tutor_drill.py). */
const beforePlaces = (e: unknown): never => { throw e instanceof ApiError && e.status === 404 ? new Refusal(serverOutdated('try again then')) : e; };

type Fetch = (url: string, init: RequestInit) => Promise<Response>;

/** Where a recording plays from: the server, with the passphrase, or a file kept on the phone (offlineApi.ts). */
export type AudioSource = { uri: string; headers?: Record<string, string> };

/**
 * The requests that write or check what the learner says about themselves, which carry Speaking about
 * yourself (`speaker`, src/core/speaker.ts; server/reader's speaker.py): lessons and their words,
 * crams, the note queue's Context sentences, Situations, One-minute talk, Replying cards, and Claude's checks of what was written.
 */
export const SPEAKER_PATHS: ReadonlySet<string> = new Set([
  '/api/lessons', '/api/lessons/review', '/api/lessons/your-words', '/api/lessons/words',
  '/api/cram/themes', '/api/cram/phrases', '/api/note-queue',
  '/api/situations/turn', '/api/situations/feedback', '/api/talk', '/api/production/check', '/api/journal/check',
  '/api/unit-cards/reply',
]);

/** `body` with the learner's speaker, for a request in SPEAKER_PATHS once they've chosen; as it was otherwise. */
export function withSpeaker(path: string, body: unknown, speaker: Speaker | null): unknown {
  if (!speaker || !SPEAKER_PATHS.has(path) || !body || typeof body !== 'object' || Array.isArray(body)) return body;
  return { ...body, speaker };
}

// `onUnauthorized` runs when the server rejects the passphrase (it was changed on the server), so
// the app can forget it and ask again instead of failing every call. `fetchImpl` has no default:
// the app's goes through the connection guard (`guardedFetch`, src/ui/connection.ts). `speaker` is
// read as each request in SPEAKER_PATHS is sent (`withSpeaker`), so one held offline goes with the
// choice as it is when it's sent.
export function createApi(
  baseUrl: string,
  passphrase: string,
  fetchImpl: Fetch,
  onUnauthorized?: () => void,
  speaker?: () => Promise<Speaker | null>,
) {
  const root = baseUrl.replace(/\/+$/, '');

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await send(method, path, body);
    if (response.status === 204) return undefined as T;
    // A 202 ("started in the background") may carry a body (transcribe answers with its state) or
    // none; reading it as JSON blindly breaks the empty ones, dropping it breaks the others.
    if (response.status === 202) {
      const text = await response.text();
      return (text ? JSON.parse(text) : undefined) as T;
    }
    return (await response.json()) as T;
  }

  async function send(method: string, path: string, given?: unknown): Promise<Response> {
    const body = speaker && method === 'POST' && SPEAKER_PATHS.has(path)
      ? withSpeaker(path, given, await speaker().catch(() => null))
      : given;
    let response: Response;
    try {
      response = await fetchImpl(root + path, {
        method,
        headers: {
          Authorization: `Bearer ${passphrase}`,
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      // The guard's own reason (offline, or a server too slow) says more than a bare failure.
      throw new ApiError(e instanceof Refusal ? e.message : new OfflineError().message, 0);
    }
    if (response.status === 401) onUnauthorized?.();
    if (!response.ok) throw new ApiError(await errorMessage(response), response.status);
    return response;
  }

  return {
    check: () => call<void>('GET', '/api/check'),
    addTopic: (name: string) => call<Topic>('POST', '/api/topics', { name }),
    suggestions: () => call<Suggestion[]>('GET', '/api/suggestions'),
    progress: () => call<Progress>('GET', '/api/progress'),
    inputTime: async (): Promise<InputTime> => {
      const out = await call<InputTime>('GET', '/api/input-time');
      return { ...out, languages: out.languages.filter((l) => isKnownLanguage(l.language)) };
    },
    markedWords: () => call<MarkedWord[]>('GET', '/api/words'),
    grammar: () => call<GrammarList>('GET', '/api/grammar'),
    drills: (points: string[], count: number) => call<DrillSet>('POST', '/api/drills', { points, count }),
    // The queued words. Asking also starts filling in any that are due, so ask again while some are waiting.
    noteQueue: () => call<NoteQueue>('GET', '/api/note-queue'),
    // These answer 202 with the queue, which `call` would drop.
    // `particle`: the learner's Thai polite ending, so a card's sentence is written as a man or a woman says it; ignored in other languages.
    queueNotes: async (language: GlossLanguage, deck: string, entries: QueueEntry[], particle?: 'khrap' | 'kha') =>
      (await send('POST', '/api/note-queue', { language, deck, entries, ...(language === 'th' && particle ? { particle } : {}) })).json() as Promise<NoteQueue>,
    retryQueuedNote: async (id: number) => (await send('POST', `/api/note-queue/${id}/retry`)).json() as Promise<NoteQueue>,
    // A word with a draft becomes ready as Claude wrote it (`hasDraft`).
    acceptQueuedDraft: async (id: number) => (await send('POST', `/api/note-queue/${id}/use-draft`)).json() as Promise<NoteQueue>,
    // After the note is saved in the editor, or when the owner removes the word.
    removeQueuedNote: (id: number) => call<void>('DELETE', `/api/note-queue/${id}`),
    // Words for a meaning typed in English, asked when the owner sends one.
    lookUpWords: async (language: Language, meaning: string) =>
      (await call<Schemas['WordLookupOut']>('POST', '/api/word-lookup', { language, meaning })).words,
    vocabCheck: (language: Language) => call<VocabBank>('GET', `/api/vocab-check?language=${language}`),
    wordSuggestions: (language: Language) => call<WordSuggestions>('GET', `/api/word-suggestions?language=${language}`),
    // Where entries stand among the language's most common words (null: past the list, or a phrase). Reads only.
    ranks: async (language: Language, words: string[]) =>
      (await call<Schemas['RanksOut']>('POST', '/api/ranks', { language, words })).ranks,
    // Not interested: the word isn't suggested for the language again.
    dismissWord: (language: Language, word: string) => call<void>('POST', '/api/word-suggestions/dismiss', { language, word }),
    // `examples`: how many lines to send (the server's default is 3). `shuffle`: a number that picks a random
    // sample from every text read instead of the latest ones; a server older than either ignores it.
    grammarPoint: (id: string, options: { examples?: number; shuffle?: number } = {}) => {
      const query = Object.entries(options).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}=${v}`).join('&');
      return call<GrammarPointPage>('GET', `/api/grammar/${encodeURIComponent(id)}${query ? `?${query}` : ''}`);
    },
    // Your topics (under /api/grammar-topics: /api/topics is Read & Listen's reading topics). The writing calls answer 202 with the topic (status writing); `call` drops a 202's body.
    topics: (language: Language) => call<{ topics: GrammarTopicRow[] }>('GET', `/api/grammar-topics?language=${language}`),
    topic: (id: number) => call<GrammarTopic>('GET', `/api/grammar-topics/${id}`),
    createTopic: async (language: Language, title: string): Promise<GrammarTopic> => (await send('POST', '/api/grammar-topics', { language, title })).json(),
    // The grammar point an image (base64, its media type) is about, as a title for New topic. Nothing is kept: the topic is made by createTopic once the title has been looked at.
    readTopicImage: (language: Language, image: string, mediaType: 'image/jpeg' | 'image/png') => call<{ title: string }>('POST', '/api/grammar-topics/read-image', { language, image, media_type: mediaType }),
    // A photo's text read by Claude, for a language the phone can't read itself (src/reader/photoText.ts).
    readPhoto: (language: GlossLanguage, image: string, mediaType: 'image/jpeg') => call<Schemas['PhotoTextOut']>('POST', '/api/photos/read', { language, image, media_type: mediaType }),
    moreTopicExamples: async (id: number): Promise<GrammarTopic> => (await send('POST', `/api/grammar-topics/${id}/examples`)).json(),
    rewriteTopic: async (id: number): Promise<GrammarTopic> => (await send('POST', `/api/grammar-topics/${id}/rewrite`)).json(),
    deleteTopic: (id: number) => call<void>('DELETE', `/api/grammar-topics/${id}`),
    // Every language's choices by point id (a point not set isn't listed), for Forms practice. `defaults`: the
    // points that are Know it only by the catalog's default, which aren't drilled (absent from an older server).
    grammarChoices: () => call<{ choices: Record<string, GrammarChoice>; defaults?: string[]; cards?: Record<string, GrammarCardStage> }>('GET', '/api/grammar/choices'),
    // The grammar points Claude wrote, every language's, for `setWrittenPoints` (read with `parseWrittenPoints`).
    writtenPoints: () => call<{ points: unknown[] }>('GET', '/api/grammar/written'),
    // A point's lesson; asking for one that has none starts writing it. Rewrite asks for fresh examples.
    grammarLesson: (id: string) => call<GrammarLesson>('GET', `/api/grammar/${encodeURIComponent(id)}/lesson`),
    rewriteGrammarLesson: (id: string) => call<GrammarLesson>('POST', `/api/grammar/${encodeURIComponent(id)}/lesson`),
    // The phone's practice answers (grammar_answers), so the server can tell when a practiced point is learned; one sent twice is kept once.
    // What went wrong on the phone (a reason given on Again, a Forms practice miss), for the weekly review (missSync.ts).
    sendMisses: (misses: MissRecord[]) =>
      call<{ saved: number }>('POST', '/api/misses', {
        misses: misses.map((m) => ({ key: m.key, language: m.language, source: m.source, reason: m.reason, at: m.answeredAt })),
      }),
    sendGrammarAnswers: (answers: GrammarAnswer[]) =>
      call<{ saved: number }>('POST', '/api/grammar/answers', {
        answers: answers.map((a) => ({ point: a.pointId, drill: a.drillId, kind: a.kind, correct: a.correct, answered_at: a.answeredAt })),
      }),
    // Automatic swaps not closed or undone yet, for the shelf's notice. A 409 from undo says which point was changed since.
    grammarRotations: () => call<{ rotations: GrammarRotation[] }>('GET', '/api/grammar/rotations'),
    dismissRotation: (id: number) => call<void>('POST', `/api/grammar/rotations/${id}/dismiss`),
    undoRotation: (id: number) => call<void>('POST', `/api/grammar/rotations/${id}/undo`),
    setGrammar: (id: string, state: GrammarSetting) =>
      call<GrammarList>('PUT', `/api/grammar/${id}`, { state }),
    // "I know through N_" (Japanese): points at that JLPT level or easier become Know it unless practiced, harder ones Don't know it.
    setGrammarLevel: (through: number) => call<GrammarList>('PUT', '/api/grammar/level', { through }),
    // How many times the next texts may use grammar not set (the Grammar dial on the wrap-up screen).
    setGrammarStretch: (uses: number) => call<GrammarList>('PUT', '/api/grammar/stretch', { uses }),
    // A language's word forms with a primer each, for the chip on a word's popup. Static on the server: no Claude call.
    forms: async (language: Language) =>
      (await call<{ forms: FormPrimer[] }>('GET', `/api/forms?language=${language}`)).forms,
    clearWord: (word: string) => call<void>('POST', '/api/words/clear', { word }),
    settings: async () => settingsFromServer(await call<ServerSettings>('GET', '/api/settings')),
    // The deck list's totals, for dundundun's Franki task to read from /api/status (countsReport.ts).
    reportCounts: (counts: { due: number; new: number }) => call<void>('PUT', '/api/franki-counts', counts),
    // WaniKani as dundundun's WaniKani tasks count it (src/wanikani/stats.ts, `waniKaniReport`).
    reportWaniKani: (r: WaniKaniReport) => call<void>('PUT', '/api/franki-wanikani', {
      reviews_now: r.reviewsNow,
      upcoming: r.upcoming.map((b) => ({ at: b.availableAt, count: b.count })),
      lessons_now: r.lessonsNow,
      lessons_done: r.lessonsDone,
      apprentice: r.apprentice,
    }),
    // The open crams for dundundun (src/core/cramsReport.ts); an empty list takes them all away.
    reportCrams: (crams: CramReport[]) => call<void>('PUT', '/api/franki-crams', { crams }),
    updateSettings: async (settings: SettingsChange) => settingsFromServer(await call<ServerSettings>('PATCH', '/api/settings', settings)),
    // null while the server is still writing the text (202): ask again in a few seconds, and
    // `onStage` is told where the write has got to (undefined from a server older than stages).
    // With `words` (the cards just studied), a text written to practice them, and with `about` (what
    // really happened, at most the server's 300 characters) written from that.
    nextText: async (topicId: number, words?: string[], onStage?: (stage: TextStage | undefined) => void, about?: string) => {
      const response = await send('POST', `/api/topics/${topicId}/next`, words?.length ? { words, ...(about ? { about } : {}) } : undefined);
      if (response.status !== 202) return (await response.json()) as ReaderText;
      let stage: TextStage | undefined;
      try {
        stage = ((await response.json()) as { stage?: TextStage | null }).stage ?? undefined;
      } catch {
        // A 202 with no body, from a server older than stages.
      }
      onStage?.(stage);
      return null;
    },
    // The easy text waiting to be listened to in a language, for Today's plan (tools/plan.ts), or null. With none
    // waiting, asking has the server write one for another day.
    earText: async (language: Language) => (await call<Schemas['EarOut']>('POST', '/api/ear-text', { language })).text,
    // With `story`, that story's episodes, first to last.
    // Audio lessons, newest first, and the languages the server can make them in. One is asked for by a scene and
    // made in the background (poll `lessons` until it's ready or failed).
    lessons: async (language?: Language) => {
      const out = await call<{ languages: Language[]; lessons: AudioLesson[]; review?: LessonReview | null }>('GET', language === undefined ? '/api/lessons' : `/api/lessons?language=${language}`);
      return { ...out, languages: out.languages.filter(isKnownLanguage) as Language[] };
    },
    // `narrator`: an English voice for this lesson's narration; left out, the server's own.
    // `particle`: a Thai lesson's polite ending, khrap or kha; the server ignores it in other languages.
    // `phrases`: the learner's own words and phrases to teach (a cram's), up to 15, instead of ones
    // Claude picks; `scene` is then the situation they're for. `register`: a cram's own, else the server's Settings one. Returns the new lesson's id.
    makeLesson: async (language: Language, scene: string, narrator?: string, particle?: 'khrap' | 'kha', phrases?: { text: string; english: string }[], register?: RegisterLevel) => {
      const response = await send('POST', '/api/lessons', {
        language, scene, ...(narrator ? { narrator } : {}), ...(particle ? { particle } : {}), ...(phrases ? { phrases } : {}), ...registerChoice(register),
      });
      return ((await response.json()) as { id: number }).id;
    },
    // Scene ideas for a lesson, written by Claude (server lesson_topics.py): fits the learner's own
    // `phrases` when they chose some, and never repeats a lesson already made or an idea in `shown`.
    lessonTopics: async (language: Language, phrases?: { text: string; english: string }[], shown?: string[]) =>
      (await call<{ topics: string[] }>('POST', '/api/lessons/topics', {
        language, ...(phrases ? { phrases } : {}), ...(shown?.length ? { shown } : {}),
      })).topics,
    // Themes to talk about at a lesson, written by Claude from the learner's words (server cram_themes.py). Adds no note and grades nothing.
    cramThemes: (request: CramThemesRequest) => call<CramThemes>('POST', '/api/cram/themes', request),
    // About eight words in the language for what a cram is for, leaving out `exclude` (server cram_words.py). Writes nothing:
    // the app tags the ones the deck has and queues the rest (core/cramWords.ts).
    cramWords: async (body: CramWordsRequest) => (await call<{ words: LessonWordCandidate[] }>('POST', '/api/cram/words', body)).words,
    // What you want to talk about, a cram's first planning step (server cram_say.py): the next question of a chat about a cram's topic. Adds no note and grades nothing.
    cramSayAsk: async (request: CramSayQuestionRequest) => (await call<Schemas['QuestionOut']>('POST', '/api/cram/say/ask', request)).question,
    // About six short phrases for what a cram is for, built from its words (server cram_phrases.py). Writes nothing: the app keeps
    // the checked ones on the cram, and none is a note (core/cramPhrases.ts).
    cramPhrases: async (body: CramPhrasesRequest) => (await call<{ phrases: { text: string; reading: string; english: string }[] }>('POST', '/api/cram/phrases', body)).phrases,
    deleteLesson: (id: number) => call<void>('DELETE', `/api/lessons/${id}`),
    // A phrase of a lesson noted for a review: Again was tapped at its turn, or it was answered slowly. Never a rating.
    markLessonPhrase: (id: number, mark: { text: string; english: string; reason: 'again' | 'slow' }) =>
      call<void>('POST', `/api/lessons/${id}/marks`, mark),
    // A lesson played to the end, so a later lesson may open by asking for its phrases (server lesson.earlier_phrases). Never a rating.
    lessonHeard: (id: number) => call<void>('POST', `/api/lessons/${id}/heard`),
    // Time spent speaking, for the weekly review (src/core/week.ts).
    logSpeaking: (log: SpeakingLog) => call<void>('POST', '/api/speaking', log),
    logHeard: (log: HeardLog) => call<void>('POST', '/api/heard-media', log),
    // The study week starting at `start` in a language: its time and its grammar and journal misses (src/core/week.ts).
    ability: (language: GlossLanguage, start: Date) => call<Ability>('GET', `/api/ability?language=${language}&start=${encodeURIComponent(start.toISOString())}`),
    week: (language: Language, start: Date) => call<WeekSummary>('GET', `/api/week?language=${language}&start=${encodeURIComponent(start.toISOString())}`),
    // Makes the review on offer from the phrases noted (no Claude call); returns its id, made in the background like a lesson.
    makeReview: async (language: Language, narrator?: string, particle?: 'khrap' | 'kha') => {
      const response = await send('POST', '/api/lessons/review', { language, ...(narrator ? { narrator } : {}), ...(particle ? { particle } : {}) });
      return ((await response.json()) as { id: number }).id;
    },
    // Makes Your words: words picked from the deck on the phone (src/core/listenWords.ts), each said with a pause to recall
    // it, then its meaning and an example; with `meaningFirst`, the meaning then a pause to say the word (no Claude call).
    makeYourWords: async (language: Language, words: { text: string; english: string; example?: string; exampleEnglish?: string }[], meaningFirst: boolean, narrator?: string, particle?: 'khrap' | 'kha') => {
      const body = {
        language,
        words: words.map((w) => ({ text: w.text, english: w.english, ...(w.example ? { example: w.example, example_english: w.exampleEnglish ?? '' } : {}) })),
        meaning_first: meaningFirst,
        ...(narrator ? { narrator } : {}),
        ...(particle ? { particle } : {}),
      };
      const response = await send('POST', '/api/lessons/your-words', body);
      return ((await response.json()) as { id: number }).id;
    },
    // A text's line as it was said: a podcast's cut from its episode, a Read & Listen text's own recording
    // (server/reader routes/clips.py). A video's line has none (404).
    lineClip: async (textId: number, line: number): Promise<Uint8Array> => {
      const response = await send('GET', `/api/texts/${textId}/lines/${line}/clip`);
      return new Uint8Array(await response.arrayBuffer());
    },
    // A phrase of the lesson as said at normal speed, cut out for a card's Audio field.
    lessonPhraseAudio: async (id: number, index: number): Promise<Uint8Array> => {
      const response = await send('GET', `/api/lessons/${id}/phrases/${index}/audio`);
      return new Uint8Array(await response.arrayBuffer());
    },
    // For the audio player, which fetches the file itself and so needs the passphrase too.
    lessonAudio: (id: number): AudioSource => ({
      uri: `${root}/api/lessons/${id}/audio`,
      headers: { Authorization: `Bearer ${passphrase}` },
    }),
    pastTexts: (story?: number) => call<PastText[]>('GET', story === undefined ? '/api/texts' : `/api/texts?story=${story}`),
    // A finished text was heard again, through to its last line. Only counted: no reading, no difficulty change.
    // `key` is this listen's own id (`listenKey`), sent again with it if it's held and resent, so the server counts it once.
    // `seconds` is how long it played, for the week's listening time (undefined for one held before it was kept).
    logListen: (textId: number, seconds: number | undefined, key?: string) => call<void>('POST', `/api/texts/${textId}/listen`, {
      ...(seconds === undefined ? {} : { seconds: Math.min(86_400, Math.max(0, Math.round(seconds))) }), ...(key ? { key } : {}),
    }),
    // The text difficulty for the current language, from the next text written (reader/difficulty.ts); answers with `next` as progress does.
    setDifficulty: (level: DifficultyLevel) => call<Progress['next']>('PUT', '/api/difficulty', { level }),
    // The current language's shelf; asking also tops it up in the background.
    // With a language, that language's shelf only read (keeping it for offline): the reader's own language stays, and nothing is written for it.
    shelf: async (language?: GlossLanguage) => {
      const shelf = await call<Shelf>('GET', language ? `/api/shelf?language=${language}` : '/api/shelf');
      // The reader's language was set to one this build doesn't know (on a newer build elsewhere):
      // its shelf would crash this one, so the fallback language's is shown, as the settings say.
      if (!isKnownLanguage(shelf.language)) return shelfFromServer(await call<Shelf>('GET', `/api/shelf?language=${FALLBACK_LANGUAGE}`));
      return shelfFromServer(shelf);
    },
    // Writes a text on a typed topic in the background; it joins the shelf when it's ready.
    writeAbout: (name: string, form: Form, model?: TextModel, genre: Genre = 'any') => call<void>('POST', '/api/shelf/write', { name, form, ...(model ? { model } : {}), ...genreChoice(genre) }),
    // Starts a new story in the current language ('' lets the server choose what it's about).
    startStory: (about: string, genre: Genre = 'any') => call<void>('POST', '/api/story', { about, ...genreChoice(genre) }),
    // A pasted text: what adding it would give (its coverage, new words, parts and cost), then adding it.
    ownTextPreview: (language: GlossLanguage, text: string, title: string) =>
      call<OwnTextPreview>('POST', '/api/own-texts/preview', { language, text, title }),
    /** Translates a video's or an episode's lines again on the server, which takes a few minutes and replaces the English as it goes. */
    translateAgain: (id: number) => call<{ started: boolean }>('POST', `/api/texts/${id}/translate-again`),
    /** Has Azure transcribe an episode again on the server, then cuts its lines again and translates them. Reading the text says how it's going (`transcribing_again`, then `retranslating`). */
    transcribeAgain: (id: number) => call<{ started: boolean }>('POST', `/api/texts/${id}/transcribe-again`),
    addOwnText: (language: GlossLanguage, text: string, title: string) =>
      call<Schemas['OwnAddedOut']>('POST', '/api/own-texts', { language, text, title }),
    // Books (server/reader routes/books.py): an EPUB's chapters, read on the phone (src/reader/epub.ts), kept on the
    // server, each made into texts only when opened (`listen` records them too), after its price.
    books: async (language: GlossLanguage) => (await call<{ books: BookListItem[] }>('GET', `/api/books?language=${language}`)).books,
    book: (id: number) => call<BookDetail>('GET', `/api/books/${id}`),
    addBook: (book: { language: GlossLanguage; title: string; author: string; chapters: { title: string; text: string }[] }) =>
      call<Schemas['BookAddedOut']>('POST', '/api/books', book),
    chapterPreview: (id: number, chapter: number) => call<ChapterPreview>('POST', `/api/books/${id}/chapters/${chapter}/preview`),
    openChapter: async (id: number, chapter: number, listen: boolean) =>
      ((await (await send('POST', `/api/books/${id}/chapters/${chapter}`, { listen })).json()) as { ids: number[] }).ids,
    removeBook: (id: number) => call<void>('DELETE', `/api/books/${id}`),
    // A YouTube video's subtitles as a text (server/reader video.py): what adding it would give (its length,
    // coverage, new words and cost), then adding it to the Your texts row, translated and glossed in the background.
    // `captions` is what the phone read from YouTube (youtubeCaptions.ts): the server can't ask for them.
    videoPreview: (language: GlossLanguage, link: string, captions: VideoCaptions) => call<VideoPreview>('POST', '/api/videos/preview', { language, link, captions }),
    addVideo: (language: GlossLanguage, link: string, captions: VideoCaptions) => call<Schemas['VideoAddedOut']>('POST', '/api/videos', { language, link, captions }),
    // Which of a playlist's videos are on the shelf already (and whether still being made).
    videoShelf: (language: GlossLanguage, ids: string[]) => call<Schemas['ShelfOut']>('POST', '/api/videos/shelf', { language, ids }),
    videoFollows: () => call<Schemas['VideoFollowsOut']>('GET', '/api/videos/follows'),
    followVideos: (follow: Schemas['VideoFollowIn']) => call<VideoFollow>('POST', '/api/videos/follow', follow),
    unfollowVideos: (kind: VideoFollowKind, source: string) => call<void>('POST', '/api/videos/unfollow', { kind, source }),
    videosSeen: (kind: VideoFollowKind, source: string, seen: string[]) => call<void>('POST', '/api/videos/seen', { kind, source, seen }),
    autoPrepare: () => call<AutoPrepare>('GET', '/api/auto-prepare'),
    autoPrepared: () => call<AutoPreparedTexts>('GET', '/api/auto-prepare/recent'),
    setAutoPrepare: (body: Schemas['AutoSourceIn']) => call<void>('POST', '/api/auto-prepare/source', body),
    autoNewVideos: (kind: AutoSourceKind, source: string, ids: string[]) => call<Schemas['NewVideosOut']>('POST', '/api/auto-prepare/new-videos', { kind, source, ids }),
    autoPrepareVideo: (body: Schemas['AutoVideoIn']) => call<Schemas['AutoVideoOut']>('POST', '/api/auto-prepare/video', body),
    // Podcasts (server/reader podcast.py): shows in Apple's directory, a show's episodes from its feed or an Apple
    // Podcasts link, then what adding an episode with a transcript would give, and adding it to the Your texts row.
    podcastSearch: (language: GlossLanguage, term: string) =>
      call<Schemas['SearchOut']>('GET', `/api/podcasts/search?language=${language}&term=${encodeURIComponent(term)}`),
    // `language` is the one the show is used in: each episode then says whether it is on the shelf already.
    podcastEpisodes: (language: GlossLanguage, link: string) => call<PodcastEpisodes>('POST', '/api/podcasts/episodes', { link, language }),
    // An episode with no transcript, transcribed by Azure in the background (its price is the episode's `transcribe_usd`),
    // then asked about until it's ready.
    transcribePodcast: (language: GlossLanguage, feed: string, guid: string) =>
      call<Schemas['TranscriptStateOut']>('POST', '/api/podcasts/transcribe', { language, feed, guid, add: true }),
    podcastTranscript: (feed: string, guid: string) =>
      call<Schemas['TranscriptStateOut']>('GET', `/api/podcasts/transcript?feed=${encodeURIComponent(feed)}&guid=${encodeURIComponent(guid)}`),
    podcastPreview: (language: GlossLanguage, feed: string, guid: string) => call<PodcastPreview>('POST', '/api/podcasts/preview', { language, feed, guid }),
    podcastKnown: (language: GlossLanguage, feed: string, guids: string[]) => call<EpisodesKnown>('POST', '/api/podcasts/known', { language, feed, guids }),
    addPodcast: (language: GlossLanguage, feed: string, guid: string) => call<Schemas['PodcastAddedOut']>('POST', '/api/podcasts', { language, feed, guid }),
    // The shows being followed, each with the newest episode with a transcript it was last opened at (`seen_guid`, '' if none).
    podcastFollows: () => call<Schemas['FollowsOut']>('GET', '/api/podcasts/follows'),
    followPodcast: (feed: string, seenGuid: string, language: GlossLanguage) => call<PodcastFollow>('POST', '/api/podcasts/follow', { feed, seen_guid: seenGuid, language }),
    // A followed show listed under another language, for one followed in the wrong one.
    movePodcast: (feed: string, language: GlossLanguage) => call<PodcastFollow>('POST', '/api/podcasts/move', { feed, language }),
    unfollowPodcast: (feed: string) => call<void>('POST', '/api/podcasts/unfollow', { feed }),
    // A followed show was opened with `guid` its newest episode with a transcript: its new ones are counted from there.
    podcastSeen: (feed: string, guid: string) => call<void>('POST', '/api/podcasts/seen', { feed, guid }),
    // The reader's language's stories, running first, then ended.
    stories: async () => {
      const out = await call<{ language: GlossLanguage; stories: StoryListItem[] }>('GET', '/api/stories');
      // Stories in a language this build doesn't know (`shelf` above) aren't listed.
      return isKnownLanguage(out.language) ? out : { language: FALLBACK_LANGUAGE, stories: [] };
    },
    // One story for its own page: as the card has it (Last time, the next episode's practice words).
    story: (id: number) => call<StoryListItem>('GET', `/api/stories/${id}`),
    // Shows a running story on the shelf's card, in place of the one there.
    pinStory: (id: number) => call<void>('POST', `/api/stories/${id}/pin`),
    // No more episodes are written; the ones written stay in Past texts.
    endStory: (id: number) => call<void>('POST', `/api/stories/${id}/end`),
    // Runs an ended story again.
    continueStory: (id: number) => call<void>('POST', `/api/stories/${id}/continue`),
    // Takes a text off the shelf unread (Not this).
    skip: (textId: number) => call<void>('POST', `/api/texts/${textId}/skip`),
    // A past text, to read again. Reading it again isn't logged.
    text: (textId: number) => call<ReaderText>('GET', `/api/texts/${textId}`),
    logReading: (textId: number, log: ReadingLog) =>
      call<void>('POST', `/api/texts/${textId}/reading`, log),
    // The option picked at the end of a story episode (an index into its choices). The server
    // writes the next episode from it once this one is logged as read, so it's sent when tapped.
    chooseNext: (textId: number, choice: number) =>
      call<void>('POST', `/api/texts/${textId}/choice`, { choice }),
    // Azure's voices in a language (any code: th, pl, es-MX), every region included.
    azureVoices: async (language: string) =>
      (await call<{ voices: AzureVoice[] }>('GET', `/api/voices?language=${encodeURIComponent(language)}`)).voices,
    // `text` spoken by an Azure voice, as MP3 bytes: a card's recording, or a voice's sample. `language` is
    // the text's (th-TH, or a code: th), which a Multilingual voice would otherwise guess from the text.
    // `reading` is a Japanese word's KanaReading, said in its place where the server reads the kanji otherwise.
    // `ipa` is said in the text's place, for a word its spelling doesn't say how to say (a Russian word told from another by stress alone).
    // Native speakers' recordings of words on Wikimedia Commons (server/reader routes/native.py): each word's
    // recordings, Lingua Libre's first, with the credit to keep; words beyond the first few come back
    // `pending`, to ask again. Then one recording's audio, trimmed and leveled, as MP3 bytes.
    nativeFind: (language: Language, words: string[]) => call<NativeFind>('POST', '/api/native/find', { language, words }),
    // Your level (server/reader level.py): the language's studied words by frequency band, the share of
    // everyday speech they make up, and one figure a study day for the trend. 404 for Toki Pona, 409
    // before the language's deck has been read.
    level: (language: GlossLanguage) => call<Level>('GET', `/api/level?language=${language}`),
    nativeAudio: async (title: string) =>
      new Uint8Array(await (await send('GET', `/api/native/audio?title=${encodeURIComponent(title)}`)).arrayBuffer()),
    speech: async (text: string, voice: string, rate = 1, language?: string, reading?: string, ipa?: string) =>
      new Uint8Array(await (await send('POST', '/api/speech', { text, voice, rate, language, reading, ipa })).arrayBuffer()),
    // `speech` for a line, with when each of `words` (its words, spaces and punctuation, in order) is said in it.
    speechTimed: async (text: string, words: string[], voice: string, rate: number, language: string) => {
      const answer = await send('POST', '/api/speech', { text, voice, rate, language, words });
      return { audio: new Uint8Array(await answer.arrayBuffer()), times: parseWordTimes(answer.headers.get('X-Word-Times'), words.length) };
    },
    // One line a story character might say, spoken in `voice` at `pitch` (a percent change), as MP3
    // bytes: the Story characters screen's way to hear a choice. Thai's line has a man's ending or a woman's.
    castSample: async (language: Language, voice: string, pitch: number, gender: 'male' | 'female') =>
      new Uint8Array(await (await send('POST', '/api/cast/sample', { language, voice, pitch, gender })).arrayBuffer()),
    // A short scene read by the narrator, a girl and a woman in the voices a story would give them now, as MP3 bytes.
    castScene: async (language: Language) =>
      new Uint8Array(await (await send('POST', '/api/cast/scene', { language })).arrayBuffer()),
    // Memory hints for a word (a leech), written by Claude on the server: asked only when the owner taps for them.
    mnemonics: async (question: { language: Language; entry: string; meaning: string; transliteration?: string; context?: string }) =>
      (await call<{ hints: string[] }>('POST', '/api/mnemonics', question)).hints,
    // Claude's answer to a question typed about the card on screen, from the conversation so far (the last turn is the
    // new question): asked only when the owner sends one (core/askCard.ts).
    askCard: async (card: { language?: Language; front: string; back: string; details?: string }, turns: { role: 'user' | 'assistant'; content: string }[]) =>
      (await call<{ answer: string }>('POST', '/api/ask-card', { language: card.language, front: card.front, back: card.back, details: card.details, turns })).answer,
    // A fix for a flagged card, suggested by Claude on the server: only the fields that change, each as its whole new HTML,
    // and why. Asked only on Fix with Claude now; the server writes nothing, the app applies it on Apply (core/fixCard.ts).
    fixCard: (body: { language?: Language; fields: Record<string, string>; reason: string; note?: string; chat?: { role: 'user' | 'assistant'; content: string }[] }) =>
      call<{ changes: Record<string, string>; explanation: string }>('POST', '/api/fix-card', body),
    // The meaning lines of WaniKani words' notes, asked before a batch of production notes is saved
    // (src/wanikani/production.ts, `sensesAsked`); only the words whose answer passed come back.
    wanikaniSenses: (body: SensesRequest) => call<SensesAnswer>('POST', '/api/wanikani-meanings', body),
    // The Thai words a phrase typed for an audio lesson (romanization, Thai or English) could mean, for the learner to pick
    // from: asked only on Find Thai in Add a word; the server writes nothing (core/lessonWords.ts).
    // `particle`: the learner's Thai polite ending, so a sentence comes back as a man or a woman says it; ignored in other languages.
    lessonWords: async (language: Language, text: string, particle?: 'khrap' | 'kha') =>
      (await call<{ candidates: LessonWordCandidate[] }>('POST', '/api/lessons/words', { language, text, ...(language === 'th' && particle ? { particle } : {}) })).candidates,
    // A Russian or Polish verb's aspect and its aspect partner, written by Claude on the server: asked only on Add to deck,
    // for the note editor to show and check (reader/mining.ts). Every field is null when there's nothing to suggest.
    aspectPair: (language: Language, word: string, line?: string) =>
      call<AspectPair>('POST', '/api/aspect-pair', { language, word, ...(line ? { line } : {}) }),
    // Cards' example sentences split and glossed as a text's lines are, for the word popovers on a card
    // (reader/cardGlosses.ts): asked once for a whole study session. `ready` is false until the
    // language's deck has been read on the server. A card's headword is asked with `parts`, and comes back split into the words it is made of.
    // Lines from texts read that use each word, up to 5 a word, the latest read first: asked once for a whole study session.
    readingLines: async (language: Language, words: string[]) =>
      (await call<{ lines: Record<string, ReadingLine[]> }>('POST', '/api/reading-lines', { language, words })).lines,
    glosses: (language: GlossLanguage, sentences: { text: string; english: string; parts?: true }[]) =>
      call<{ ready: boolean; sentences: Word[][] }>('POST', '/api/glosses', { language, sentences }),
    // The meaning of a tapped word nothing glosses, from Claude on the server (kept there, so a second tap is free): asked
    // only when the popover opens on a word with none. `english` is the line it was tapped in, which tells Claude the sense. Null when there is none to give.
    wordMeaning: async (language: GlossLanguage, word: string, english?: string) =>
      (await call<{ meaning: string | null }>('POST', '/api/word-meaning', { language, word, ...(english ? { english } : {}) })).meaning,
    // A line's grammar and vocabulary explained by Claude on the server: asked on the owner's tap, kept per
    // line there. `simple` is a second, plainer version.
    explainLine: async (textId: number, line: number, simple: boolean, inLanguage = false) => {
      const answer = await call<{ points: ExplainPoint[]; grammar?: LineGrammar[] }>('POST', `/api/texts/${textId}/lines/${line}/explain`, { simple, in_language: inLanguage });
      // A server older than step 3 sends no grammar.
      return { points: answer.points, grammar: answer.grammar ?? [] };
    },
    // Whether a native speaker would say a line, judged by Claude on the server: asked on the owner's tap and
    // kept per line there.
    // The owner's own writing, checked by Claude on their tap (production.py). Never kept, never graded.
    checkWriting: (request: WritingRequest) => call<WritingCheck>('POST', '/api/production/check', request),
    // The writing journal (journal.py): the language's entries, the kinds of mistake their first checks found
    // in the last `days` days (0: all time) and the day's idea; an entry checked and kept; one entry; a delete.
    journal: (language: Language, days?: number) =>
      call<JournalHome>('GET', `/api/journal?language=${language}${days === undefined ? '' : `&days=${days}`}`),
    checkJournal: (request: JournalCheckRequest) => call<JournalEntry>('POST', '/api/journal/check', request),
    journalEntry: (id: number) => call<JournalEntry>('GET', `/api/journal/${id}`),
    deleteJournalEntry: (id: number) => call<void>('DELETE', `/api/journal/${id}`),
    // Sentences to say, one a word; more are written in the background. `writing` is false when the server can't write any.
    sentences: (language: Language, count: number) =>
      call<{ sentences: SentencePrompt[]; wait: SentenceWait | null }>('POST', '/api/sentences', { language, count }),
    // A take of the owner's (base64 WAV) scored against the text it should say. The take isn't kept.
    // What the next scene brings back: lines corrected in Situations, Sentences, One-minute talk and Replying cards and not said right since.
    // The newest mistake on each grammar point, every language's, for the next lesson (read with `parseCorrectedPoints`).
    correctedPoints: () => call<Schemas['ToTeachListOut']>('GET', '/api/corrections/points').then((got) => got.points),
    corrections: (language: Language) => call<Schemas['CorrectionsOut']>('GET', `/api/corrections?language=${language}`).then((got): Correction[] => got.corrections),
    /** Says that a correction was no mistake, or takes that back (src/reader/notMistake.ts): it's never counted or brought back. Answers with what that changed: the ones it had started over. */
    notAMistake: (id: number, dismissed: boolean) => call<Schemas['NotMistakeOut']>('POST', `/api/corrections/${id}/dismissed`, { dismissed }).then((got): EarlierOutcome[] => got.earlier),
    situationScenes: (language: Language) => call<Schemas['ScenesOut']>('GET', `/api/situations/scene-list?language=${language}`).then((r) => r.scenes),
    // Before a scene the learner starts: who they're talking to, and where they are and why.
    situationSetup: (conversation: SituationConversation) => call<SituationSetup>('POST', '/api/situations/setup', conversation),
    // `speak` false asks for no recording: the app reads the line with the phone's voice (the Azure voices setting is off).
    situationTurn: (conversation: SituationConversation, speak = true) => call<SituationTurn>('POST', '/api/situations/turn', { ...conversation, speak }),
    // A role-play's place (picture/play.ts): a server older than role-plays has none.
    situationPlace: (language: Language, place: string, speak: boolean) => call<Schemas['PlaceOut']>('POST', '/api/situations/place', { language, place, speak }).catch(beforePlaces),
    // What there is to drill of a word the learner typed, and the rounds of a drill (picture/drill.ts): not on an older server either.
    situationDrillUses: (language: Language, typed: string) => call<Schemas['DrillUsesOut']>('POST', '/api/situations/drill/uses', { language, typed }).catch(beforePlaces),
    situationDrill: (request: Schemas['DrillIn']) => call<Schemas['DrillOut']>('POST', '/api/situations/drill', request).catch(beforePlaces),
    situationDrawings: (language: Language, things: { name: string; what: string }[]) => call<Schemas['DrawOut']>('POST', '/api/situations/place/drawings', { language, things }).then((r) => r.drawings),
    situationDrawingWrong: (name: string) => call<void>('DELETE', `/api/situations/place/drawings/${encodeURIComponent(name)}`),
    // One of their lines spoken slowly, recorded the first time: the clip's key for `situationAudio`, null if it couldn't be.
    // `gender`: the turn's `voice`, or without one the speaker's gender.
    situationSlow: (language: Language, gender: string, line: string) => call<{ audio: string | null }>('POST', '/api/situations/slow', { language, gender, line }),
    situationFeedback: (conversation: SituationConversation) => call<SituationFeedback>('POST', '/api/situations/feedback', conversation),
    // A copy of a past conversation, for Claude to check (reader/conversationCopies.ts), in place of the one sent before.
    keepConversationCopy: (id: string, copy: ConversationCopy) => call<void>('PUT', `/api/conversations/${id}`, copy),
    deleteConversationCopy: (id: string) => call<void>('DELETE', `/api/conversations/${id}`),
    deleteConversationCopies: () => call<void>('DELETE', '/api/conversations'),
    // A One-minute talk as the phone heard it: its words, and with `fix` at most two things to say right next time.
    // Claude is asked only for those, and the server keeps nothing of the talk but a corrected sentence.
    checkTalk: (talk: { language: Language; topic: string; text: string; fix: boolean; particle?: 'khrap' | 'kha' }) => call<TalkCheck>('POST', '/api/talk', talk),
    // What a course unit's Listening or Replying card asks (unit_cards.py): written the first time it's asked for and kept there, so `writing` means ask again later.
    unitCards: (request: Schemas['UnitCardsIn']) => call<UnitCards>('POST', '/api/unit-cards', request),
    // What the learner answered a Replying card's line, corrected, and what they say back. Kept nowhere but as a corrected line.
    checkReply: (reply: Omit<Schemas['ReplyIn'], 'speaker'>) => call<ReplyCheck>('POST', '/api/unit-cards/reply', reply),
    // A phrase of a finished conversation explained, and Claude's answer to a question about it, as explainPhrase and
    // askPhrase do for a text's. The server keeps neither, so the whole conversation goes with each.
    explainSaid: (said: SituationPhrase, simple: boolean, inLanguage = false) =>
      call<PhraseExplanation>('POST', '/api/situations/phrase', { ...said, simple, in_language: inLanguage }),
    askSaid: async (said: SituationPhrase, turns: { role: 'user' | 'assistant'; content: string }[], inLanguage = false) =>
      (await call<{ answer: string }>('POST', '/api/situations/ask', { ...said, turns, in_language: inLanguage })).answer,
    situationAudio: (key: string) => ({
      uri: `${root}/api/situations/audio/${encodeURIComponent(key)}`,
      headers: { Authorization: `Bearer ${passphrase}` },
    }),
    // A phrase selected in the text (as it appears there), explained the same way and kept per phrase. `line` is its
    // first line and `toLine` its last: a phrase can run on into the next lines (reader/phrase.ts, MAX_PHRASE_LINES).
    explainPhrase: (textId: number, line: number, toLine: number, phrase: string, simple: boolean, inLanguage = false) =>
      call<PhraseExplanation>('POST', `/api/texts/${textId}/lines/${line}/phrase`, { phrase, simple, in_language: inLanguage, to_line: toLine }),
    // Claude's answer to a question typed about a selected phrase, from the conversation so far (the last turn is the
    // new question): asked only when the owner sends one. The server keeps the conversation for a couple of hours
    // (`phraseChat`), so it comes back when the popup is reopened (ui/reader/usePhraseQuestions.ts). `line` and
    // `toLine` are the phrase's first and last lines, as for explainPhrase.
    askPhrase: async (textId: number, line: number, toLine: number, phrase: string, turns: { role: 'user' | 'assistant'; content: string }[], inLanguage = false) =>
      (await call<{ answer: string }>('POST', `/api/texts/${textId}/lines/${line}/ask`, { phrase, turns, in_language: inLanguage, to_line: toLine })).answer,
    // The conversation kept about a phrase since its last answer; none once it has expired.
    phraseChat: async (textId: number, line: number, phrase: string) =>
      (await call<{ turns: { role: 'user' | 'assistant'; content: string }[] }>('GET', `/api/texts/${textId}/lines/${line}/ask?phrase=${encodeURIComponent(phrase)}`)).turns,
    // Why a word has the form it has in its line (the form quiz's Explain), kept per word.
    explainForm: async (textId: number, line: number, word: Word) =>
      (await call<{ explanation: FormExplanation }>('POST', `/api/texts/${textId}/lines/${line}/form`, {
        word: word.text, lemma: word.lemma, form: word.form?.name, helper: word.form?.helper ?? '',
      })).explanation,
    // Records a line's slow version if it isn't yet, and says when each of the line's words is spoken in it
    // (one entry per word, null for none): the normal recording's times don't fit.
    slowTimes: (textId: number, line: number) => call<{ times: (Word['time'] | null)[] }>('GET', `/api/texts/${textId}/lines/${line}/slow`),
    // For the audio player, which fetches the file itself and so needs the passphrase too.
    // `rate` below normal asks for the slow recording, which the server makes the first time (`slowTimes` does too).
    audioSource: (textId: number, line: number, rate = 1): AudioSource => ({
      uri: `${root}/api/texts/${textId}/lines/${line}/audio${isSlow(rate) ? '?speed=slow' : ''}`,
      headers: { Authorization: `Bearer ${passphrase}` },
    }),
  };
}

export type Api = ReturnType<typeof createApi>;

// The longest a typed topic and a story's subject may be (WriteIn and StoryIn in server/reader routes/topics.py).
// The server refuses longer with a 422 whose detail is a list, so the fields stop at these instead.
export const MAX_TOPIC_CHARS = 150;
// The most a pasted text may hold (server/reader own_text.py, MAX_CHARS); the server refuses more, saying how much there is.
export const MAX_OWN_TEXT_CHARS = 30_000;
// A pasted text's title (routes/own_texts.py, OwnTextIn.title).
export const MAX_OWN_TITLE_CHARS = 150;
export const MAX_STORY_ABOUT_CHARS = 200;

export async function errorMessage(response: Response): Promise<string> {
  if (response.status === 401) return "That passphrase isn't right.";
  // Caddy answers 502 when the reader service isn't running beside the sync server.
  if (response.status === 502) {
    return "Reading and listening isn't running on your sync server. Turn it on there (server/README.md says how), then try again.";
  }
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body.detail === 'string') return body.detail;
    // FastAPI's validation refusal (422): a list of { loc, msg }, the first one named.
    if (Array.isArray(body.detail)) {
      const first = body.detail[0] as { loc?: unknown; msg?: unknown } | undefined;
      if (first && typeof first.msg === 'string') {
        const field = Array.isArray(first.loc) ? first.loc.filter((p) => typeof p === 'string' && p !== 'body').pop() : undefined;
        // A Situations game (picture/games.ts) is the app's to name, not something typed: a server that refuses it is from before it.
        // One that misses the friend at the bar is from when they always walked in (picture/meeting.ts).
        if (field === 'game' || field === 'friend') return serverOutdated('try again then');
        return `The server couldn't accept that (${field ? `${field}: ` : ''}${first.msg}). Change it and try again.`;
      }
    }
  } catch {
    // Not JSON; fall through to the generic message.
  }
  return `Something went wrong on the server (${response.status}). Try again.`;
}
