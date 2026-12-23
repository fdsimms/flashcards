import { copyFileSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FILL_EXAMPLES, FORMS_FILL_KEY, fillsForms, formsFillFromValue, setAnkiFormsFill, startFillsForms } from '../../src/anki/formsFill';
import { utf8Encode } from '../../src/anki/protobuf';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 11, 23, 12);

describe('the daily fill of word forms', () => {
  it('reads what the server reads: true or false for every language, or each language on its own', () => {
    expect(fillsForms(formsFillFromValue('true'), 'pl')).toBe(true);
    expect(fillsForms(formsFillFromValue(utf8Encode('false')), 'pl')).toBe(false);
    const own = formsFillFromValue('{"on": true, "languages": {"pl": false, "de": "yes"}}');
    expect(own).toEqual({ on: true, languages: { pl: false } });
    expect([fillsForms(own, 'pl'), fillsForms(own, 'de')]).toEqual([false, true]);
    // Thai has no forms to fill, whatever is on.
    expect(fillsForms(own, 'th')).toBe(false);
    for (const bad of [undefined, null, '', 'nope', '[1]', '"yes"']) expect(formsFillFromValue(bad)).toEqual({ languages: {} });
  });

  it('comes on with a language started from zero, unless it was turned off', () => {
    expect(startFillsForms({ languages: {} }, 'pl')).toBe(true);
    expect(startFillsForms({ languages: {} }, 'th')).toBe(false);
    expect(startFillsForms({ on: false, languages: {} }, 'pl')).toBe(false);
    expect(startFillsForms({ on: false, languages: { pl: true } }, 'pl')).toBe(true);
  });

  it('names the key and the languages the server does', () => {
    const python = readFileSync(join(__dirname, '../../server/mcp/franki_mcp/forms.py'), 'utf8');
    expect(python).toContain(`AUTO_FILL_KEY = "${FORMS_FILL_KEY}"`);
    const codes = [.../^FILL_LANGUAGES = \{(.*)\}$/m.exec(python)![1].matchAll(/"(\w\w)":/g)].map((m) => m[1]);
    expect(codes.sort()).toEqual(Object.keys(FILL_EXAMPLES).sort());
  });

  it("saves a language's choice in the kept collection, where a sync sends it, and never over one made when a language starts", async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'forms-')), 'collection.anki2');
    copyFileSync(FIXTURE, file);
    const db = await nodeSyncDb(file);
    const stored = async () => (await db.first<{ val: Uint8Array; usn: number }>('SELECT val, usn FROM config WHERE KEY = ?', FORMS_FILL_KEY));
    await setAnkiFormsFill(db, 'pl', true, NOW, true);
    expect(formsFillFromValue((await stored())!.val)).toEqual({ languages: { pl: true } });
    expect((await stored())!.usn).toBe(-1);
    await setAnkiFormsFill(db, 'pl', false, NOW);
    await setAnkiFormsFill(db, 'pl', true, NOW, true);
    await setAnkiFormsFill(db, 'de', true, NOW, true);
    expect(formsFillFromValue((await stored())!.val)).toEqual({ languages: { de: true, pl: false } });
    // Every language off, as the server wrote it before, stays off when one starts.
    await db.run('UPDATE config SET val = ? WHERE KEY = ?', utf8Encode('false'), FORMS_FILL_KEY);
    await setAnkiFormsFill(db, 'pl', true, NOW, true);
    expect(formsFillFromValue((await stored())!.val)).toEqual({ on: false, languages: {} });
    await setAnkiFormsFill(db, 'pl', true, NOW);
    expect(formsFillFromValue((await stored())!.val)).toEqual({ on: false, languages: { pl: true } });
  });
});
