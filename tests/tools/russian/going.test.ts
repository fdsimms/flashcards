import { describe, expect, it } from 'vitest';
import { explanationBlocks, grammarPoint } from '../../../src/core/grammar';
import { GOING_PERSONS, GOING_PREFIXES, GOING_ROWS, goingText } from '../../../src/tools/russian/going';

/** The catalog's table of forms on a point: the person, then the verb on foot and the one by vehicle. */
const table = (id: string) => new Map(explanationBlocks(grammarPoint(id)!.explanation).flatMap((b) => (b.kind === 'table' ? b.table.rows.map((r) => r.map((c) => c.map((x) => x.text).join(''))) : [])).map(([who, ...forms]) => [who, forms]));

describe('the verbs for going', () => {
  it('have the forms the catalog\'s pages give', () => {
    for (const [row, id] of [[0, 'ru.motion'], [1, 'ru.motion_often']] as const) {
      const forms = table(id);
      GOING_ROWS[row].verbs.forEach((v, i) => expect(GOING_PERSONS.map((who) => forms.get(who)?.[i]), v.verb).toEqual([...v.forms]));
    }
  });
  it('say each verb\'s own line with a form of it', () => {
    for (const { verbs } of GOING_ROWS) for (const v of verbs) {
      const stem = v.forms[1].replace(/(ёшь|ешь|ишь)$/, '');
      expect(v.text.split(/[ .]/).some((w) => v.forms.includes(w) || w.startsWith(stem)), v.verb).toBe(true);
    }
  });
});

it('names every prefix on the word that has it', () => {
  for (const p of GOING_PREFIXES) expect(p.says, p.english).toContain(`${p.prefix}-`);
  expect(goingText()).toContain('Он вышел из комнаты. He came out of the room.');
});
