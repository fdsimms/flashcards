import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { ENGLISH_FORMS } from './englishVerbs';
import { builtinFrames, FRAME_CATEGORIES, FRAME_THEMES, GAP, JAPANESE_FORM_LABELS } from './frames';
import { MAX_ENGLISH, MAX_ID, MAX_PATTERN, ROMAN_LANGUAGES, SLOT_MARK } from './userFrames';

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
    /** How a frame's English can word the slot's word (`inflect`), and the forms of a Japanese verb a pattern can ask for (`form`). */
    englishForms: [...ENGLISH_FORMS],
    formLabels: [...JAPANESE_FORM_LABELS],
    themes: FRAME_THEMES.map((t) => ({ id: t.id, title: t.title })),
    /** Languages whose patterns need a `roman` line (a romanization, or kana for Japanese). */
    romanLanguages: [...ROMAN_LANGUAGES],
    /** Every language by code, with the name the notes' Language field uses (lowercase). */
    languages: Object.fromEntries(LANGUAGE_ORDER.map((l) => [l, LANGUAGES[l].name.toLowerCase()])),
    limits: { id: MAX_ID, english: MAX_ENGLISH, pattern: MAX_PATTERN },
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
