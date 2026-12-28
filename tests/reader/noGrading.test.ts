/**
 * Read & Listen never grades a card from exposure and never adds one without an approval step
 * (CLAUDE.md, Read & Listen). Its code, logic, screens and routes alike, imports nothing that
 * answers, schedules or writes cards and notes: not the scheduler, not the Anki writeback, not the
 * repo.
 *
 * Besides the files named below, every screen, hook and route that imports from `src/reader/` is
 * scanned, so one living outside `src/ui/reader/` (a shared hook like Add to deck) is checked
 * without anyone remembering to add it. The ones that may import a writer are named in `EXEMPT`
 * with the reason, the way a coverage test names what it leaves out.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..', '..');
const READER = join(ROOT, 'src', 'reader');
const UI = join(ROOT, 'src', 'ui');
const UI_READER = join(UI, 'reader');
const ROUTES = join(ROOT, 'src', 'app');
const READ_TAB = join(ROUTES, '(tabs)', '(read)');
// Anything that answers, schedules or writes cards and notes.
const FORBIDDEN = /from '[^']*(core\/scheduler|core\/session|anki\/writeback|anki\/noteWrites|anki\/noteService|db\/[a-zA-Z]+)'/;
// A screen, hook or route that uses something from src/reader/.
const USES_READER = /from '(\.\.\/)+reader\//;

/** Files that import from src/reader/ and may import a writer, by group, with the reason. Paths from the repo root. */
const EXEMPT: Record<string, string[]> = {
  // The review screen is the answer button: grading is its job. It uses Read & Listen's practice
  // and production checks, which never rate (CLAUDE.md, "Nothing feeds FSRS but the answer button").
  'the review screen': ['src/ui/Review.tsx', 'src/ui/SessionMisses.tsx'],
  // Practice's screens and the voice settings, which use Read & Listen's server (the grammar
  // catalog, recordings, voices) and import only the Repo type, for the repo they're handed
  // (useHearingAudio: the phone's voice settings, when a word has no recording; drillClips: the
  // Azure voice chosen for a skill drill's language; SkillHearing: a Hearing sounds card's words in Review,
  // where a pick is only marked in the drill and the rating is the learner's tap).
  // The tools' own logic is held to the rule by tests/tools/noGrading.test.ts.
  'Practice, voices and speaking, which import only the Repo type': [
    'src/ui/FormsDrill.tsx', 'src/ui/FormsHistory.tsx', 'src/ui/FormsPractice.tsx', 'src/ui/SpeakingSettings.tsx',
    'src/ui/Voices.tsx', 'src/ui/tools/GrammarDrill.tsx', 'src/ui/tools/ToolScreen.tsx', 'src/ui/tools/index.tsx',
    'src/ui/usePhoneSpeech.ts', 'src/ui/useWordAudio.ts', 'src/ui/tools/useHearingAudio.ts', 'src/ui/drillClips.ts', 'src/ui/SkillHearing.tsx',
  ],
  // A cram's Listen row and its Add (src/core/cram.ts) use Read & Listen for an audio lesson from the
  // cram's words and to find a word to make a card for (CramMakeCards for every word jotted down in
  // the lesson at once), and import only the NoteStore type; the
  // cram's tag is written by useCrams.ts, which nothing in src/reader imports. The talking points
  // (CramThemes, CramThemeDetail) ask Read & Listen for themes to talk about and import only the
  // NoteStore and Repo types, the second for the phone's voice; CramTalk reads a theme's questions
  // aloud the same way. Suggest words (CramSuggest) asks for words for the cram's subject and imports only
  // the NoteStore type; the deck's words are tagged by useCrams.ts, and its Phrases mode only keeps lines on the cram. Editing a phrase (CramPhraseEdit) writes to the cram alone. A cram's practice round (CramRound) reads the language's voice name from src/reader/ and imports only the NoteStore type; its answers are practice, never a rating (tests/core/cramRound.test.ts). Planning's first step (CramSay) asks
  // the same server for a talking point written from what the learner said in English, and the ideas kept
  // are saved on the cram by keepThemes; both import only the NoteStore type. Its words step (CramPlanWords)
  // tags the deck's words through useCrams.ts and keeps frame sentences as phrases on the cram, and the
  // Next card (CramNext) only opens the cram's own screens; both import only the NoteStore type. A word to
  // learn goes to the note queue, where saving the note in the editor (or Approve all, after its alert) is the approval.
  // The crams report for dundundun (useCramsReport) reads the notes to work out each cram's step for the day, and sends it.
  'a cram, which imports only the NoteStore and Repo types': [
    'src/ui/cram/CramLesson.tsx', 'src/ui/cram/CramListen.tsx', 'src/ui/cram/CramMakeCards.tsx', 'src/ui/cram/CramNext.tsx', 'src/ui/cram/CramPhraseEdit.tsx', 'src/ui/cram/CramPlanWords.tsx', 'src/ui/cram/CramQuestions.tsx', 'src/ui/cram/CramRound.tsx', 'src/ui/cram/CramSay.tsx', 'src/ui/cram/CramSuggest.tsx', 'src/ui/cram/CramTalk.tsx', 'src/ui/cram/CramThemeDetail.tsx', 'src/ui/cram/CramThemes.tsx', 'src/ui/cram/CramWords.tsx', 'src/ui/cram/keepThemes.ts', 'src/ui/useCramsReport.ts',
  ],
  // The lesson word picker lists the decks' notes to choose a lesson's words from, and imports only the NoteStore type; it reads, and writes nothing.
  'the audio lesson word picker, which imports only the NoteStore type': ['src/ui/reader/LessonWordPicker.tsx'],
  // Settings, Languages to ask (src/core/answerFirst.ts): it takes the language names from src/reader/, imports only the
  // Repo type and saves one setting.
  'Languages to ask, which imports only the Repo type': ['src/ui/AnswerLanguages.tsx'],
  // Speaking about yourself, which Thai's polite ending follows: it imports only the AnkiLink type, and saves that one setting.
  'Speaking about yourself, which imports only the AnkiLink type': ['src/ui/speakerPref.ts'],
  // Linking an aspect partner already in the deck (usePairFollowUps, after a verb is saved in the note
  // editor or approved from the queue) is the one save outside them: it happens once "Link them" is
  // tapped in the alert that names both. That tap is the approval; every new note still opens in the
  // note editor or goes through the queue.
  // Approve all (queued notes) saves every ready note as the editor would, once "Add N notes" is tapped in
  // the alert that names how many; the screen itself imports no writer, and an Approve all never runs
  // without that alert.
  'approved by an alert': ['src/ui/usePairFollowUps.ts', 'src/ui/useApproveQueued.ts'],
  // The review screen's "not this word" box (src/core/senseContrast.ts). It reads Read & Listen's
  // language decks and note queue to say where Add sends a word and whether one is already waiting,
  // and Add itself goes through useAddMinedWord. The one thing it saves is the card's own note with
  // a word taken out of SenseContrast, on the x's tap, with Undo. It never answers or adds a card.
  'the review screen\'s box of words a Sense rules out': ['src/ui/useSenseContrast.ts'],
  // The duplicate check for the note queue reads the deck's notes and imports only the Repo and NoteStore
  // types: the queue takes off a filled-in word the deck already has (useNoteQueue), and Practice and the
  // crams don't offer one (useWordInDeck). Neither saves a note or touches a card.
  'the note queue\'s duplicate check, which only reads the deck': ['src/ui/useNoteQueue.ts', 'src/ui/useWordInDeck.ts'],
  // The weekly review (src/core/week.ts) reads the review history and the deck options' desired retention
  // (`paramsForDeck`) to count a week, as Stats does, and asks Read & Listen for the week's time and misses.
  // It writes nothing to a card or the collection: the focus it keeps is on the phone, for Today's plan.
  'the weekly review, which only reads the history': ['src/ui/WeekReview.tsx'],
  // The Languages page (src/core/maintaining.ts) reads last week's answers to say what each language took, and saves which
  // languages are being maintained, a setting: nothing is written to a card. Both import only the Repo and AnkiLink types.
  'the Languages page, which reads the history and saves one setting': ['src/ui/Languages.tsx', 'src/ui/maintainingPref.ts'],
  // The weekly test's results (src/tools/weeklyTest.ts) read the deck options' weights (`paramsForDeck`) to say how
  // likely a missed point's card is to be remembered, and can save next week's focus on the phone. Nothing is written
  // to a card or the collection, and the test's answers are never a rating.
  'the weekly test\'s results, which only read a card\'s chance': ['src/ui/weeklyTest/WeeklyTestResults.tsx'],
  // The phone's misses sent to Read & Listen (src/reader/missSync.ts): it reads the review log's reasons given on
  // Again and Forms practice's answers, and sends them. Nothing is written to a card or the collection.
  'the phone\'s misses sent for the weekly review, which only reads the history': ['src/ui/missSync.ts'],
  // Conjugation practice reads the deck's verbs and imports only the Repo type; the one thing it saves is that a
  // tense's table was practiced, on the phone. It never answers or writes a card.
  'conjugation practice, which only reads the deck': ['src/ui/ConjugationPractice.tsx'],
  // Review's Listening and Replying cards (src/tools/unitTalk.ts) ask the server for what they say and for a reply's correction.
  // They import only the Repo and AnkiLink types, to read the voices and which decks' skill cards are paused; the rating
  // is the learner's tap on Review's own buttons.
  'Listening and Replying cards, which read settings and rate nothing': ['src/ui/useSkillTalk.ts', 'src/ui/useUnitTalks.ts'],
};
const ALL_EXEMPT = Object.values(EXEMPT).flat();

/** Every .ts/.tsx file under `dir`, at any depth. */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const path = join(dir, f);
    if (statSync(path).isDirectory()) return walk(path);
    return /\.tsx?$/.test(f) ? [path] : [];
  });
}

describe('Read & Listen', () => {
  const files = [
    ...readdirSync(READER).filter((f) => /\.tsx?$/.test(f)).map((f) => join(READER, f)),
    // Its screens and the hooks only they use (src/ui/reader/), and the pieces of it other screens hold.
    ...readdirSync(UI_READER, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f)).map((f) => join(UI_READER, f)),
    ...readdirSync(UI).filter((f) => /^(useReader\.ts|useCardGlosses\.ts|CardSentence\.tsx)$/.test(f)).map((f) => join(UI, f)),
    // read-words opens the note editor for a marked word: saving there is the approval step.
    ...readdirSync(ROUTES).filter((f) => /^read(er|-.*)?\.tsx$/.test(f)).map((f) => join(ROUTES, f)),
    // The Read & Listen tab's home (and its stack layout) lives in its own route group.
    ...readdirSync(READ_TAB).filter((f) => /\.tsx$/.test(f)).map((f) => join(READ_TAB, f)),
  ];
  for (const f of [...walk(UI), ...walk(ROUTES)]) {
    if (!files.includes(f) && USES_READER.test(readFileSync(f, 'utf8'))) files.push(f);
  }

  it('keeps its screens in src/ui/reader/, where this test looks', () => {
    const strays = readdirSync(UI).filter((f) => /^Read/.test(f));
    expect(strays, 'move these into src/ui/reader/').toEqual([]);
  });

  it('scans its logic, its screens and its routes', () => {
    expect(files.some((f) => f.endsWith('Reader.tsx'))).toBe(true);
    expect(files.some((f) => f.endsWith('ReadShelf.tsx'))).toBe(true);
    expect(files.some((f) => f.endsWith('ReadLanguage.tsx'))).toBe(true);
    expect(files.some((f) => f.endsWith('session.ts'))).toBe(true);
    expect(files.some((f) => f.endsWith('useReader.ts'))).toBe(true);
    expect(files.some((f) => f.endsWith('useFormQuiz.ts'))).toBe(true);
    expect(files.some((f) => f.endsWith(join('app', 'read-words.tsx')))).toBe(true);
    expect(files.some((f) => f.endsWith(join('app', 'reader.tsx')))).toBe(true);
    expect(files.some((f) => f.endsWith(join('(read)', 'read.tsx')))).toBe(true);
    // Found by its import of src/reader/, not by name or folder.
    expect(files.some((f) => f.endsWith('useAddMinedWord.ts'))).toBe(true);
  });

  it('matches what it is meant to catch', () => {
    expect(FORBIDDEN.test("import { review } from '../core/scheduler';")).toBe(true);
    expect(FORBIDDEN.test("import { writeAnkiAnswer } from '../anki/writeback';")).toBe(true);
    expect(FORBIDDEN.test("import type { Repo } from '../db/repo';")).toBe(true);
    expect(FORBIDDEN.test("import { startSession } from '../reader/session';")).toBe(false);
  });

  it('imports nothing that grades or writes cards', () => {
    const hits = files.filter((f) => FORBIDDEN.test(readFileSync(f, 'utf8'))).map((f) => relative(ROOT, f));
    expect(hits.filter((f) => !ALL_EXEMPT.includes(f))).toEqual([]);
  });

  it('keeps the exemptions honest', () => {
    const scanned = files.map((f) => relative(ROOT, f));
    // Each one is still scanned and still needs its exemption, and none is listed twice.
    const gone = ALL_EXEMPT.filter((f) => !scanned.includes(f));
    const clean = ALL_EXEMPT.filter((f) => scanned.includes(f) && !FORBIDDEN.test(readFileSync(join(ROOT, f), 'utf8')));
    const twice = ALL_EXEMPT.filter((f, i) => ALL_EXEMPT.indexOf(f) !== i);
    expect({ gone, clean, twice }).toEqual({ gone: [], clean: [], twice: [] });
  });
});
