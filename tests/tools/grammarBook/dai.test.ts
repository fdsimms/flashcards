import { describe, expect, it } from 'vitest';
import type { Note } from '../../../src/core/types';
import { DAI_SHOWN, DAI_VERBS, daiLines, daiPattern, daiVerbs } from '../../../src/tools/grammarBook/dai';
import { omniNote } from '../../support/fixtures';

const th = (Entry: string, over: Record<string, string> = {}, tags: string[] = []): Note => ({ ...omniNote({ Entry, Meaning: 'x', ...over }), id: Entry, tags });
const [go] = DAI_VERBS;

describe('ได้ on a verb', () => {
  it('goes before it for what happened and after it for what is possible', () => {
    const said = (['before', 'after'] as const).flatMap((place) => (['statement', 'negative', 'question'] as const).map((kind) => { const p = daiPattern(go, place, kind); return [p.text, p.english]; }));
    expect(said).toEqual([
      ['ได้ไป', 'I got to go.'], ['ไม่ได้ไป', "I didn't go."], ['ได้ไปไหม', 'Did you get to go?'],
      ['ไปได้', 'I can go.'], ['ไปไม่ได้', "I can't go."], ['ไปได้ไหม', 'Can I go?'],
    ]);
  });
  it('says what each word is, and which is ได้', () => {
    expect(daiPattern(go, 'after', 'negative').parts).toEqual([{ text: 'ไป', is: 'verb' }, { text: 'ไม่', is: 'not' }, { text: 'ได้', is: 'can', dai: true }]);
  });
  it('is shown on the verbs being studied, or the commonest with none of them', () => {
    const notes = [th('ซื้อ'), th('ไป'), th('หมา'), th('พัก')];
    expect(daiVerbs(notes, new Set(['ซื้อ', 'หมา', 'พัก'])).map((v) => v.word)).toEqual(['ซื้อ', 'พัก']);
    expect(daiVerbs(notes, new Set()).map((v) => v.word)).toEqual(DAI_VERBS.slice(0, DAI_SHOWN).map((v) => v.word));
  });
});

describe('the sentences on the cards', () => {
  it('are the ones with ได้ as a word, the studied cards first, once each', () => {
    const notes = [
      th('อ่าน', { Context: 'ผม<b>อ่าน</b>ได้', ContextTranslation: 'I can read.' }),
      th('ฟัง', { Context: 'ไม่ได้ยินเลย', ContextTranslation: "I can't hear at all." }),
      th('เขียน', { Context: 'เขียนไม่ได้', ContextTranslation: "I can't write it." }),
      th('เขียนได้', { Context: 'เขียนไม่ได้', ContextTranslation: "I can't write it." }),
      th('นอน', { Context: 'นอนได้' }),
    ];
    expect(daiLines(notes, new Set(['เขียน']))).toEqual([
      { text: 'เขียนไม่ได้', before: 'เขียนไม่', mark: 'ได้', after: '', english: "I can't write it." },
      { text: 'ผมอ่านได้', before: 'ผมอ่าน', mark: 'ได้', after: '', english: 'I can read.' },
    ]);
  });
  it('leave out skill cards and other languages', () => {
    const line = { Context: 'ไปได้', ContextTranslation: 'I can go.' };
    expect(daiLines([th('ไป', line, ['skill']), th('go', { ...line, Language: 'english' })], new Set())).toEqual([]);
  });
});
