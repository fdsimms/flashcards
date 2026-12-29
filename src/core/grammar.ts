// Franki's grammar points, from the catalog Read & Listen's server reads too
// (server/reader/src/franki_reader/grammar_points.json; docs/grammar.md has the fields and the plan).
// Bundled into the app, so a feature on the phone (Forms practice) can name a point and link to it
// with Read & Listen off. Whether the owner practices or knows a point stays on the server.
import catalog from '../../server/reader/src/franki_reader/grammar_points.json';

/** The languages with grammar points: Read & Listen's languages, by the code Forms practice reads from a note. */
export type GrammarLanguage = 'th' | 'es' | 'de' | 'fr' | 'ru' | 'el' | 'pl' | 'nb' | 'ja' | 'en';

export interface GrammarPointInfo {
  /** `<language>.<name>`, the id the server and every text's record use: "es.preterite". */
  id: string;
  language: GrammarLanguage;
  /** As the Grammar screen shows it: "Preterite". */
  name: string;
  /** What a drill calls it before its answer is shown, where the name doesn't say it on its own: read it through `grammarCue`. */
  cue?: string;
  /** What it does, in a few words and with no example in it: "Finished past events". */
  note: string;
  /** Examples of it, with their English where the language isn't English: "hablé, comió, fueron". Shown apart from the note, so it isn't read as the point itself (`noteWithExample`). */
  example: string;
  /** The Forms field's groups this point is ("preterite"), as Forms practice reads them. */
  forms: string[];
  /**
   * The points it is built on, by id: ones whose lesson teaches a form its sentences use, or the form theirs is made from
   * (θα γράψω from έγραψα). Its card doesn't start until each of theirs has settled (`neededPoints`, src/tools/lessonFirst.ts).
   */
  needs: string[];
  /**
   * The words of the deck its sentences are said with besides the one in the gap (อยู่ใน_ needs ใน), as a note's Entry has them. Its
   * card isn't started until each has been answered once (`stepNeeds`, src/tools/skillWords.ts), and its course teaches
   * them by then.
   */
  words: string[];
  /** When to use it, how it's formed and what it's confused with, for its page: paragraphs split by a blank line, `**words in the language**`. */
  explanation: string;
  /** Points worth comparing it with, in the same language, by id. */
  related: string[];
  /** Its place in the order a language's points are learned in, 1 first; a point Claude wrote has none. */
  level?: number;
  /** Japanese's JLPT level, 5 for N5 (the easiest) up to 1 for N1; other languages have none. */
  jlpt?: number;
  /**
   * Whether the point is named after its own word (all of Thai's, Greek να, Japanese ている). A drill on it
   * can't name the point or ask for its word, since the learner already knows it: see `drillOptions`.
   */
  wordNamed: boolean;
  /** Written by Claude when the catalog ran out (the server's written_points.py), not in the bundled catalog. */
  written?: boolean;
}

type CatalogEntry = Omit<GrammarPointInfo, 'language' | 'forms' | 'needs' | 'words' | 'wordNamed'> & { language: string; forms?: string[]; needs?: string[]; words?: string[]; word_named?: boolean };

export const GRAMMAR_POINTS: readonly GrammarPointInfo[] = (catalog.points as CatalogEntry[]).map((p) => ({
  ...p,
  language: p.language as GrammarLanguage,
  forms: p.forms ?? [],
  needs: p.needs ?? [],
  words: p.words ?? [],
  wordNamed: p.word_named === true,
}));

/** The note and its example as one line, for a footnote that has no room for the labeled example: "Finished past events. Example: hablé, comió, fueron". */
export function noteWithExample(p: { note: string; example: string }): string {
  return `${p.note}. Example: ${p.example}`;
}

/** A piece of a point's example on its page: the language's words, their English under them where it's given, and whether they can be read aloud. */
export interface ExamplePart {
  text: string;
  english?: string;
  /** Every word of `text` is the language's own, so a voice in it can say it. */
  playable: boolean;
}

const LATIN = /[a-z]/i;

/**
 * A point's example in the pieces its page shows: "ไปนะ, I'm off, okay?" is the Thai with its English, and
 * "θα πάω, I'll go; θα ήθελα, I'd like" two of them. In a language written in Latin letters nothing marks where the
 * English starts, except lowercase words after a finished sentence ("Skąd pani jest?, where are you from?"), so the
 * rest is one piece. One of those Claude wrote may hold English anywhere, so it isn't read aloud, and neither is a
 * pattern ("will + infinitive").
 */
export function exampleParts(p: Pick<GrammarPointInfo, 'example' | 'language' | 'written'>): ExamplePart[] {
  if (['th', 'ru', 'el', 'ja'].includes(p.language)) {
    if (!LATIN.test(p.example)) return [{ text: p.example, playable: true }];
    return p.example.split('; ').map((piece) => {
      const at = /^([^a-z]+?), (.*)$/i.exec(piece);
      return at ? { text: at[1], english: at[2], playable: true } : { text: piece, playable: !LATIN.test(piece) };
    });
  }
  const said = /^(.*[.?!]), ([a-z].*)$/.exec(p.example);
  if (said) return [{ text: said[1], english: said[2], playable: true }];
  return [{ text: p.example, playable: !p.written && !p.example.includes('+') }];
}

// The points Claude wrote, as Read & Listen's server last listed them (setWrittenPoints).
let writtenPoints: readonly GrammarPointInfo[] = [];

/**
 * Puts the points Claude wrote beside the catalog's, replacing the last list, so a point's page,
 * lesson and drills find them as they find the catalog's. One with a catalog point's id is left out.
 */
export function setWrittenPoints(points: readonly GrammarPointInfo[]): void {
  const catalog = new Set(GRAMMAR_POINTS.map((p) => p.id));
  writtenPoints = points.filter((p) => !catalog.has(p.id)).map((p) => ({ ...p, written: true }));
}

const LANGUAGE_CODES: readonly string[] = ['th', 'es', 'de', 'fr', 'ru', 'el', 'pl', 'nb', 'ja', 'en'];

/** The written points in what `GET /api/grammar/written` sends (or the phone's copy of it); anything malformed is left out. */
export function parseWrittenPoints(raw: unknown): GrammarPointInfo[] {
  if (!Array.isArray(raw)) return [];
  const text = (v: unknown) => (typeof v === 'string' ? v : null);
  const out: GrammarPointInfo[] = [];
  for (const p of raw) {
    const id = text(p?.id), name = text(p?.name), note = text(p?.note), example = text(p?.example);
    if (!id || !name || note === null || example === null || !LANGUAGE_CODES.includes(p?.language)) continue;
    out.push({
      id, name, note, example,
      language: p.language as GrammarLanguage,
      forms: [],
      needs: [], words: [],
      explanation: text(p.explanation) ?? '',
      related: Array.isArray(p.related) ? p.related.filter((r: unknown): r is string => typeof r === 'string') : [],
      wordNamed: p.word_named === true,
      written: true,
    });
  }
  return out;
}

/** A language's points, in the catalog's order, then the ones Claude wrote. */
export function grammarPointsFor(language: string): GrammarPointInfo[] {
  return [...GRAMMAR_POINTS, ...writtenPoints].filter((p) => p.language === language);
}

/** The point a Forms group belongs to ("preterite" in Spanish is es.preterite), if any. */
export function grammarPointForForms(language: string, group: string): GrammarPointInfo | undefined {
  const wanted = group.trim().toLocaleLowerCase();
  return grammarPointsFor(language).find((p) => p.forms.some((f) => f.toLocaleLowerCase() === wanted));
}

/** A point by id, if the catalog has it or Claude wrote it. */
export function grammarPoint(id: string): GrammarPointInfo | undefined {
  return GRAMMAR_POINTS.find((p) => p.id === id) ?? writtenPoints.find((p) => p.id === id);
}

/**
 * What a drill calls a point before its answer is shown: its name without the words being asked for, so it says which of
 * several ways to say a sentence is wanted. "กำลัง (in the middle of)" is "in the middle of", and "Plural nouns (tacos, papas)"
 * is "Plural nouns". A name that can't be cut that way has a `cue` of its own; undefined where a point has neither.
 */
export function grammarCue(p: Pick<GrammarPointInfo, 'name' | 'cue' | 'wordNamed'>): string | undefined {
  if (p.cue) return p.cue;
  const [, name, aside] = /^(.*?)\s*(?:\(([^()]*)\))?$/.exec(p.name) ?? [];
  return (p.wordNamed ? aside : name) || undefined;
}

/** One run of an explanation's text; `language` marks words in the language being learned, shown apart. */
export interface ExplanationRun { text: string; language: boolean }

/** A table in an explanation: a header row, then body rows, every cell as runs (`parl**ais**` marks the ending). */
export interface ExplanationTable { head: ExplanationRun[][]; rows: ExplanationRun[][][] }

/** A piece of an example sentence; `marked` is the part the lesson is about (`kaw**ę**`). */
export interface ExamplePiece { text: string; marked: boolean }

/** A sentence on a line of its own, with its English under it (`> Piję kaw**ę**. = I'm drinking coffee.`). */
export interface ExplanationExample { said: ExamplePiece[]; english: string }

/** One block of an explanation, in order: text, a section heading (`## How it's formed`), a table (lines starting with `|`) or examples (lines starting with `> `). */
export type ExplanationBlock =
  | { kind: 'text'; runs: ExplanationRun[] }
  | { kind: 'heading'; text: string }
  | { kind: 'table'; table: ExplanationTable }
  | { kind: 'examples'; examples: ExplanationExample[] };

function explanationRuns(text: string): ExplanationRun[] {
  return text.split('**').map((t, i) => ({ text: t, language: i % 2 === 1 })).filter((run) => run.text);
}

/** `| je | parl**ais** |` as its cells; a `|---|` rule line gives none. */
function tableCells(line: string): ExplanationRun[][] | null {
  const cells = line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
  return cells.every((cell) => /^:?-{2,}:?$/.test(cell)) ? null : cells.map(explanationRuns);
}

function explanationExample(line: string): ExplanationExample {
  const [said, ...english] = line.slice(2).split(' = ');
  return { said: said.split('**').map((t, i) => ({ text: t, marked: i % 2 === 1 })).filter((p) => p.text), english: english.join(' = ') };
}

export const exampleText = (example: ExplanationExample): string => example.said.map((p) => p.text).join('');

/** An example's words as drawn (`pieces`, which join back to it), each cut where the marked part starts and ends. */
export function markPieces(said: readonly ExamplePiece[], pieces: readonly string[]): ExamplePiece[][] {
  const marked = said.flatMap((p) => Array.from({ length: p.text.length }, () => p.marked));
  let at = 0;
  return pieces.map((piece) => {
    const out: ExamplePiece[] = [];
    for (let i = 0; i < piece.length; i++, at++) {
      const last = out[out.length - 1];
      if (last && last.marked === !!marked[at]) last.text += piece[i];
      else out.push({ text: piece[i], marked: !!marked[at] });
    }
    return out;
  });
}

/**
 * An explanation in order, as the page shows it: blank lines split blocks, `**...**` marks the language's words, a
 * block of lines that all start with `|` is a table (the first line is its header), and a line starting with `## `
 * is a section heading. A block of lines that all start with `> ` is examples. A table, heading or examples are only for the points the catalog writes: Read & Listen's server
 * writes plain paragraphs.
 */
export function explanationBlocks(explanation: string): ExplanationBlock[] {
  return explanation.split(/\n\s*\n/).map((block) => block.trim()).filter(Boolean).map((block): ExplanationBlock => {
    const lines = block.split('\n').map((line) => line.trim());
    if (lines.every((line) => line.startsWith('|'))) {
      const [head = [], ...rows] = lines.map(tableCells).filter((cells): cells is ExplanationRun[][] => cells !== null);
      return { kind: 'table', table: { head, rows } };
    }
    if (lines.every((line) => line.startsWith('> '))) return { kind: 'examples', examples: lines.map(explanationExample) };
    if (block.startsWith('## ')) return { kind: 'heading', text: block.slice(3).trim() };
    return { kind: 'text', runs: explanationRuns(block) };
  });
}

/** An explanation's text as paragraphs of runs, leaving out its headings and tables, each example a run of the language (what Read & Listen's glosses read). */
export function explanationParagraphs(explanation: string): ExplanationRun[][] {
  return explanationBlocks(explanation).flatMap((block) => {
    if (block.kind === 'examples') return block.examples.map((e) => [{ text: exampleText(e), language: true }]);
    return block.kind === 'text' ? [block.runs] : [];
  });
}
