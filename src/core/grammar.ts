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
  /** What it does, in a few words and with no example in it: "Finished past events". */
  note: string;
  /** Examples of it, with their English where the language isn't English: "hablé, comió, fueron". Shown apart from the note, so it isn't read as the point itself (`noteWithExample`). */
  example: string;
  /** The Forms field's groups this point is ("preterite"), as Forms practice reads them. */
  forms: string[];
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

type CatalogEntry = Omit<GrammarPointInfo, 'language' | 'forms' | 'wordNamed'> & { language: string; forms?: string[]; word_named?: boolean };

export const GRAMMAR_POINTS: readonly GrammarPointInfo[] = (catalog.points as CatalogEntry[]).map((p) => ({
  ...p,
  language: p.language as GrammarLanguage,
  forms: p.forms ?? [],
  wordNamed: p.word_named === true,
}));

/** The note and its example as one line, for a footnote that has no room for the labeled example: "Finished past events. Example: hablé, comió, fueron". */
export function noteWithExample(p: { note: string; example: string }): string {
  return `${p.note}. Example: ${p.example}`;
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

/** One run of an explanation's text; `language` marks words in the language being learned, shown apart. */
export interface ExplanationRun { text: string; language: boolean }

/** An explanation as paragraphs of runs: blank lines split paragraphs, `**...**` marks the language's words. */
export function explanationParagraphs(explanation: string): ExplanationRun[][] {
  return explanation.split(/\n\s*\n/).map((para) => para.trim()).filter(Boolean).map((para) =>
    para.split('**').map((text, i) => ({ text, language: i % 2 === 1 })).filter((run) => run.text),
  );
}
