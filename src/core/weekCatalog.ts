import { LANGUAGE_ORDER } from '../reader/languages';
import { HEARING_FOR_MISS } from '../tools/hearing';
import { grammarPointsFor } from './grammar';
import { CARD_THEMES, focusDrill, JOURNAL_THEMES } from './week';

/**
 * What the MCP's `weekly_review` and `set_week_focus` need to name a week's misses and its focus as the
 * phone does (server/mcp/franki_mcp/week.py), written out of week.ts to
 * server/mcp/franki_mcp/week_catalog.json: what each reason given on Again and each journal kind is
 * counted under, and which themes can be a focus in each language, worked out by `focusDrill` itself.
 * The server has no copy of the rules to keep in step; `tests/core/weekCatalog.test.ts` fails when the
 * file is stale, and `npm run catalog:week` rewrites it.
 */
export interface WeekCatalog {
  /** A reason given on Again (a MissReason key) to its theme. A missed sense (`sense:2`) counts as `meaning`. */
  cardThemes: Record<string, { key: string; label: string }>;
  /** A journal kind to the theme it's counted under (a case ending, `case:<case>`, as `case`); any other kind is its own, `journal:<kind>`. */
  journalThemes: Record<string, string>;
  /** Forms practice's two reasons to their themes. */
  formsThemes: Record<'gender' | 'endings', string>;
  /** Each language's themes that can be a focus: those `focusDrill` opens a drill for (a grammar point's as `grammar:<id>`). */
  focusable: Record<string, string[]>;
}

export function weekCatalog(): WeekCatalog {
  const focusable: Record<string, string[]> = {};
  for (const language of LANGUAGE_ORDER) {
    const keys = [
      ...new Set([...Object.values(CARD_THEMES).map((t) => t.key), ...Object.keys(HEARING_FOR_MISS[language] ?? {})]),
      ...grammarPointsFor(language).map((p) => `grammar:${p.id}`),
    ];
    // Any deck name: forms practice needs the language's deck, which the MCP knows the learner has.
    const open = keys.filter((k) => focusDrill(k, language, 'deck') !== null).sort();
    if (open.length) focusable[language] = open;
  }
  return { cardThemes: CARD_THEMES, journalThemes: JOURNAL_THEMES, formsThemes: { gender: 'gender', endings: 'endings' }, focusable };
}
