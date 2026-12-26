import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { ENGLISH_FORMS } from './englishVerbs';
import { GRAMMAR_POINTS } from '../core/grammar';
import { ADJECTIVE_FORM_LABELS, builtinFrames, CASE_FORM_LABELS, FORM_LABELS, FRAME_CATEGORIES, FRAME_THEMES, GAP, NOUN_FORM_LABELS } from './frames';
import { MAX_ENGLISH, MAX_ID, MAX_LESSON, MAX_PATTERN, ROMAN_LANGUAGES, SLOT_MARK } from './userFrames';
import { coursePosition } from './courses';
import type { Language } from '../reader/api';

/**
 * The app's own Sentence frames, written out for the MCP (server/mcp/franki_mcp/frames.py) to list, to check the
 * owner's frames against, to suggest new ones from, and to build the frames' skill cards from (skills.py, with the owner's
 * frames and skill_catalog.json's `frameCards`). The server has no copy of the frames to keep in step:
 * `tests/tools/framesCatalog.test.ts` fails when server/mcp/franki_mcp/frames_catalog.json is stale, and
 * `npm run catalog:frames` rewrites it. It holds only the built-in frames; the owner's are in the collection.
 */
export function framesCatalog() {
  const built = builtinFrames();
  return {
    categories: [...FRAME_CATEGORIES],
    /** How a frame's English can word the slot's word (`inflect`), and the forms of a verb a pattern can ask for in each language whose notes have them (`form`). */
    englishForms: [...ENGLISH_FORMS],
    formLabels: Object.fromEntries(Object.entries(FORM_LABELS).map(([l, labels]) => [l, [...labels]])),
    /** The case forms of a noun a pattern can ask for, in each language whose noun notes have them (`form` too). */
    caseFormLabels: Object.fromEntries(Object.entries(CASE_FORM_LABELS).map(([l, labels]) => [l, [...labels]])),
    /** The other forms of a noun (`form` too): German's and Norwegian's from the Forms field, and the plural Spanish and French make by rule. */
    nounFormLabels: Object.fromEntries(Object.entries(NOUN_FORM_LABELS).map(([l, labels]) => [l, [...labels]])),
    /** The forms of a describing word (`form` too): Greek's neuter, for a thing nobody has named. */
    adjectiveFormLabels: Object.fromEntries(Object.entries(ADJECTIVE_FORM_LABELS).map(([l, labels]) => [l, [...labels]])),
    /**
     * The catalog's grammar points a pattern can be practice for (`point`), each with its language, its name (its card's title),
     * its place in its language's course (`course`, src/tools/courses.ts; null when no unit teaches it) and its level: the
     * order they start in is the course's, then the level's (`pointFrames`).
     */
    points: Object.fromEntries(GRAMMAR_POINTS.map((p) => [p.id, { language: p.language, name: p.name, course: coursePosition(p.language as Language, p.id) ?? null, level: p.level ?? null }])),
    themes: FRAME_THEMES.map((t) => ({ id: t.id, title: t.title })),
    /** Languages whose patterns need a `roman` line (a romanization, or kana for Japanese). */
    romanLanguages: [...ROMAN_LANGUAGES],
    /** Every language by code, with the name the notes' Language field uses (lowercase). */
    languages: Object.fromEntries(LANGUAGE_ORDER.map((l) => [l, LANGUAGES[l].name.toLowerCase()])),
    limits: { id: MAX_ID, english: MAX_ENGLISH, pattern: MAX_PATTERN, lesson: MAX_LESSON },
    /** What goes where the word does: in a pattern, and in what the owner types. */
    gap: GAP,
    slotMark: SLOT_MARK,
    frames: built.frames.map((f) => ({
      id: f.id, theme: f.theme, english: f.english, slot: f.slot, kind: f.kind,
      ...(f.verb ? { verb: true } : {}), ...(f.inflect ? { inflect: f.inflect } : {}),
    })),
    patterns: built.patterns,
  };
}
