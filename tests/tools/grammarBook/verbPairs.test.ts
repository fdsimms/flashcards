import { describe, expect, it } from 'vitest';
import { verbPairs } from '../../../src/tools/grammarBook/verbPairs';
import { CHITAT, MOCH, PROCHITAT, RU_NOTES, SMOCH } from './ruWords';

describe('verbPairs', () => {
  it('puts both verbs of a pair in each time, with nothing for a whole action going on now', () => {
    const [pair] = verbPairs(RU_NOTES, new Set(), 'ru');
    expect([pair.word, pair.meaning, pair.imperfective.stressed, pair.perfective.stressed]).toEqual(['читать', 'to read', 'чита́ть', 'прочита́ть']);
    expect(pair.rows).toEqual([
      { name: 'Past', imperfective: 'читал', perfective: 'прочитал' },
      { name: 'Now', imperfective: 'читаю' },
      { name: 'Future', imperfective: 'буду читать', perfective: 'прочитаю' },
      { name: 'Do it!', imperfective: 'читай', perfective: 'прочитай' },
    ]);
  });
  it('leaves out the command for a verb that has none', () => {
    expect(verbPairs([MOCH, SMOCH], new Set(), 'ru')[0].rows.map((r) => r.name)).toEqual(['Past', 'Now', 'Future']);
  });
  it('is each pair once, one being studied by either verb first', () => {
    expect(verbPairs(RU_NOTES, new Set(), 'ru').map((p) => p.word)).toEqual(['читать', 'мочь']);
    expect(verbPairs(RU_NOTES, new Set(['смочь']), 'ru').map((p) => [p.word, p.studied])).toEqual([['мочь', true], ['читать', false]]);
  });
  it('needs both verbs, with their forms', () => {
    expect(verbPairs([CHITAT], new Set(), 'ru')).toEqual([]);
    expect(verbPairs([CHITAT, { ...PROCHITAT, fields: { ...PROCHITAT.fields, Forms: '' } }], new Set(), 'ru')).toEqual([]);
    expect(verbPairs(RU_NOTES, new Set(), 'pl')).toEqual([]);
  });
});
