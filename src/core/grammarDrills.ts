// Grammar drills (docs/grammar.md, step 5): a round of questions on a few grammar points, asked when the
// learner opens one from a point's page, and the answers the phone keeps of them. Nothing here is spaced and
// nothing touches a card: a point comes back on a schedule as its own card in Review (src/tools/grammarCards.ts).
import { grammarPoint, type GrammarPointInfo } from './grammar';
import { wordIndex } from './highlight';

/** One answer in a drill, as the phone keeps it (`grammar_answers`). */
export interface GrammarAnswer {
  pointId: string;
  /** The drill it was given in: answers given together count together. */
  drillId: string;
  /** `card`: a sentence of the point's card in Review (`cardAnswers`), marked Missed it or Got it. */
  kind: 'which' | 'gap' | 'card';
  correct: boolean;
  /** ISO. */
  answeredAt: string;
}

/** The choices a point can have, as Read & Listen's server keeps them. */
export type DrillState = 'practice' | 'avoid' | 'normal' | 'unset';

/** Questions in a drill. */
export const DRILL_QUESTIONS = 10;

/** What a point can be practiced with, as its page lists it. */
export type PracticeKind =
  /** Questions: name the point in a line read, and fill a gap (the server mixes the two). */
  | 'questions'
  /** Fill a gap that needs this word or one of its rivals, for a point named after its word. */
  | 'contrast'
  /** Forms practice on the point's verb forms (a tool of its own, not spaced here). */
  | 'forms';

/**
 * The practice that makes sense for a point. A point named after its word (Thai's all) isn't asked
 * as "which is this?" or as a gap that always takes that word: the learner just tapped it, so the
 * answer is given. It's practiced against the words that compete with it instead, and has nothing
 * when none of its related points is a word too (ต้อง). Other points get the questions, and Forms
 * practice when they have forms.
 */
export function practiceKinds(point: GrammarPointInfo): PracticeKind[] {
  if (point.wordNamed) {
    const rivals = point.related.filter((r) => grammarPoint(r)?.wordNamed);
    return rivals.length ? ['contrast'] : [];
  }
  return point.forms.length ? ['questions', 'forms'] : ['questions'];
}

const CASES = ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'prepositional', 'vocative'];

/** What Forms practice on a point's forms asks, for its page: "Conjugate past verbs.", "Put words in the genitive." */
export function formsPracticeDetail(forms: readonly string[]): string {
  const named = forms.join(' and ');
  return forms.length && forms.every((f) => CASES.includes(f.toLocaleLowerCase())) ? `Put words in the ${named}.` : `Conjugate ${named} verbs.`;
}

/** Whether the drills have anything to ask about a point (not Forms practice, which is its own tool). */
export function hasDrill(pointId: string): boolean {
  const point = grammarPoint(pointId);
  return !!point && practiceKinds(point).some((k) => k !== 'forms');
}

/**
 * A grammar card's sentences as answers, for Read & Listen's rotation and the Know it suggestion, which count how a
 * point's practice goes: one per sentence marked, under a drill id of the card and its study day. None when the card
 * already has answers for that day (it came back after Again, or its answer was undone and given again), so a day's
 * first try is what counts. Practice's record only: the card's rating is the learner's tap, and nothing here reaches it.
 */
export function cardAnswers(pointId: string, cardId: string, day: string, results: readonly boolean[], at: Date, have: readonly GrammarAnswer[]): GrammarAnswer[] {
  const drillId = `card-${cardId}-${day}`;
  if (have.some((a) => a.drillId === drillId)) return [];
  // A millisecond apart: the server keeps one answer per point, drill and time.
  return results.map((correct, i) => ({ pointId, drillId, kind: 'card' as const, correct, answeredAt: new Date(at.getTime() + i).toISOString() }));
}

/** A point's drill answers since `since`, right and in all, for the Know it suggestion. */
export function drillResults(pointId: string, answers: GrammarAnswer[], since: Date): { answers: number; right: number } {
  const mine = answers.filter((a) => a.pointId === pointId && new Date(a.answeredAt) >= since);
  return { answers: mine.length, right: mine.filter((a) => a.correct).length };
}

// ---------------------------------------------------------------------------------------------
// A drill's questions, as the screen asks them

/** A question as Read & Listen's server sends it (`POST /api/drills`; src/reader/api.ts calls it DrillQuestion). */
export type DrillQuestionIn =
  | { kind: 'which'; point: string; line: string; words: string[]; english: string; title: string; choices: string[] }
  // `for`: the point whose drill it was asked in, when a rival word's question is mixed into it (a
  // point named after its word); the answer counts for that point. Absent otherwise.
  | { kind: 'gap'; id: number; point: string; for?: string; before: string; answer: string; after: string; english: string; wrong: string[]; hint: string };

export interface DrillPrompt {
  pointId: string;
  kind: 'which' | 'gap';
  /** The sentence around what's asked: for "which", the line split at the point's words. */
  before: string;
  /** The words asked about ("which") or the gap's answer ("gap"), shown once answered. */
  middle: string;
  after: string;
  english: string;
  /** Shown above the sentence: for a gap, the point and the hint ("Preterite · ir, nosotros"); a point whose name holds the answer (all of Thai's, Greek να) is left out, so only the hint. */
  label: string;
  /** "From Al mercado", for a line read. */
  source?: string;
  /** What to pick from, shuffled; the answer is one of them. */
  choices: string[];
  answer: string;
  /** Whether a gap can be typed (a "which" is always picked). */
  typable: boolean;
}

function shuffled<T>(xs: T[], random: () => number): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The questions as the screen asks them, in the server's order. One for a point the app's catalog doesn't have is left out. */
export function drillPrompts(questions: DrillQuestionIn[], random: () => number = Math.random): DrillPrompt[] {
  const out: DrillPrompt[] = [];
  for (const q of questions) {
    const point = grammarPoint(q.point);
    if (!point) continue;
    if (q.kind === 'which') {
      // Never asked for a point named after its word (an older server may still send one).
      if (point.wordNamed) continue;
      const names = q.choices.map((id) => grammarPoint(id)?.name).filter((n): n is string => !!n);
      const word = q.words[0] ?? '';
      const lower = q.line.toLocaleLowerCase();
      // Offsets in the lowercased line only hold when lowercasing kept its length.
      const at = lower.length === q.line.length ? wordIndex(lower, word.toLocaleLowerCase()) : wordIndex(q.line, word);
      if (at < 0 || names.length < 2) continue;
      out.push({
        pointId: point.id, kind: 'which',
        before: q.line.slice(0, at), middle: q.line.slice(at, at + word.length), after: q.line.slice(at + word.length),
        english: q.english, label: 'Which is the underlined part?', source: `From ${q.title}`,
        choices: shuffled(names, random), answer: point.name, typable: false,
      });
    } else {
      // A point named after its word ("να (to, so that)", "Conditional (бы)") would print the answer above the gap,
      // whole or in part: "θα (will, would)" above "θα πάμε", "ている" above "食べている".
      const gives = point.language === 'th' || namesAnswer(point.name, q.answer);
      const names = gives ? [] : [point.name];
      out.push({
        pointId: q.for && grammarPoint(q.for) ? q.for : point.id, kind: 'gap', before: q.before, middle: q.answer, after: q.after, english: q.english,
        label: [...names, q.hint].filter(Boolean).join(' · '),
        choices: shuffled([q.answer, ...q.wrong], random), answer: q.answer, typable: true,
      });
    }
  }
  return out;
}

/**
 * Whether a point's name holds the answer, or a word of it: "θα (will, would)" above "θα πάμε",
 * "ている" above "食べている", "Future with będę" above "będę czytać". A word in another script than
 * the gloss's counts inside a longer one (Japanese has no spaces); a Latin one only as a whole word,
 * so the English of a name ("Past tense") isn't found inside the answer's letters.
 */
export function namesAnswer(name: string, answer: string): boolean {
  const n = name.toLocaleLowerCase();
  const a = answer.trim().toLocaleLowerCase();
  if (!a) return false;
  if (n.includes(a)) return true;
  const answerWords = new Set(a.split(/[\s,.!?¿¡]+/u));
  return n.split(/[\s,;:·()/+]+/u).some((w) => !!w && (/[^\p{Script=Latin}\d'’]/u.test(w) ? a.includes(w) : answerWords.has(w)));
}

/** What to say about points that got no question, if any. */
export function missingNote(missing: string[], writing: boolean): string | undefined {
  const names = missing.map((id) => grammarPoint(id)?.name).filter((n): n is string => !!n);
  if (!names.length) return undefined;
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
  return writing
    ? `No questions for ${list} yet. They're being written now, so try again in a minute.`
    : `No questions for ${list} yet. Read a text that uses it, or add a Claude key to Read & Listen's server to have questions written.`;
}
