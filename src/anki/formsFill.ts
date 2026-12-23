import type { Language } from '../reader/api';
import { utf8Decode, utf8Encode } from './protobuf';
import type { SyncDb } from './sync/collectionSync';
import { parseJson, stringifyJson } from './sync/json';
import { COL_MODIFIED_SQL } from './writeback';

/**
 * Which languages the server fills in new words' forms for, once a day (the MCP's daily fill, `auto_fill_loop` in
 * server/mcp/franki_mcp/forms.py), kept in the Anki collection so both read it: `{"on": bool, "languages": {"pl": true}}`,
 * where a language's own choice comes before `on` and neither is off. The MCP wrote a plain true or false for every
 * language before, and still does, so that is read too. The sentences and lessons that ask a form wait for the words
 * that have one, so Start from zero turns its language's on, unless the learner has decided already.
 */
export const FORMS_FILL_KEY = 'frankiFormsAutoFill';

/** The languages the fill has forms for (`FILL_LANGUAGES` in forms.py), each with a form and its word, for the switch's hint. */
export const FILL_EXAMPLES: Partial<Record<Language, { form: string; word: string }>> = {
  es: { form: 'hablo', word: 'hablar' },
  pl: { form: 'kawę', word: 'kawa' },
  ru: { form: 'книгу', word: 'книга' },
  fr: { form: 'parlons', word: 'parler' },
  de: { form: 'spricht', word: 'sprechen' },
  el: { form: 'γράφεις', word: 'γράφω' },
  nb: { form: 'snakket', word: 'snakke' },
  ja: { form: '食べて', word: '食べる' },
};

export interface FormsFillConfig {
  /** Every language with no choice of its own; undefined until decided. */
  on?: boolean;
  languages: Record<string, boolean>;
}

export function formsFillFromValue(val: Uint8Array | string | null | undefined): FormsFillConfig {
  if (val == null) return { languages: {} };
  let parsed: unknown;
  try { parsed = parseJson(typeof val === 'string' ? val : utf8Decode(val)); } catch { return { languages: {} }; }
  if (typeof parsed === 'boolean') return { on: parsed, languages: {} };
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return { languages: {} };
  const o = parsed as Record<string, unknown>;
  const languages: Record<string, boolean> = {};
  if (o.languages && typeof o.languages === 'object' && !Array.isArray(o.languages)) {
    for (const [k, v] of Object.entries(o.languages)) if (typeof v === 'boolean') languages[k] = v;
  }
  return { ...(typeof o.on === 'boolean' ? { on: o.on } : {}), languages };
}

/** What the learner (or Claude for them) has decided for `language`; undefined when nothing has been. */
export const formsFillChoice = (config: FormsFillConfig, language: Language): boolean | undefined => config.languages[language] ?? config.on;

/** Whether the fill runs for `language`. */
export const fillsForms = (config: FormsFillConfig, language: Language): boolean => !!FILL_EXAMPLES[language] && formsFillChoice(config, language) === true;

/** Whether starting `language` from zero leaves the fill on: it has forms, and it isn't turned off already. */
export const startFillsForms = (config: FormsFillConfig, language: Language): boolean => !!FILL_EXAMPLES[language] && formsFillChoice(config, language) !== false;

const toConfig = (c: FormsFillConfig): string =>
  stringifyJson({ ...(c.on === undefined ? {} : { on: c.on }), languages: Object.fromEntries(Object.entries(c.languages).sort(([a], [b]) => a.localeCompare(b))) });

/**
 * Saves `language`'s choice in the kept collection, where a sync carries it, leaving the other languages' as they are.
 * With `ifUndecided`, nothing is written over a choice already made, so starting a language never turns back on what was turned off.
 */
export async function setAnkiFormsFill(db: SyncDb, language: Language, on: boolean, now: Date, ifUndecided = false): Promise<void> {
  await db.transaction(async () => {
    const config = formsFillFromValue((await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', FORMS_FILL_KEY))?.val);
    const choice = formsFillChoice(config, language);
    if (choice === on || (ifUndecided && choice !== undefined)) return;
    await db.run('INSERT OR REPLACE INTO config (KEY, usn, mtime_secs, val) VALUES (?, -1, ?, ?)',
      FORMS_FILL_KEY, Math.floor(now.getTime() / 1000), utf8Encode(toConfig({ ...config, languages: { ...config.languages, [language]: on } })));
    await db.run(COL_MODIFIED_SQL, now.getTime());
  });
}
