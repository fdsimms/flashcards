import { describe, expect, it } from 'vitest';
import { renderCard } from '../../src/core/cards';
import { soundAlikeIndex, soundAlikesOf, withSoundAlikes } from '../../src/core/soundAlikes';
import type { Note } from '../../src/core/types';

const note = (id: string, fields: Record<string, string>): Note => ({ id, deck: 'Languages', model: 'Omnilanguage', tags: [], fields: { Meaning: id, ...fields } });
const thai = (id: string, Entry: string, Pronunciation: string) => note(id, { Entry, Pronunciation, Language: 'Thai' });
const ja = (id: string, Entry: string, KanaReading: string) => note(id, { Entry, KanaReading, Language: 'Japanese' });
const ids = (notes: Note[], of: Note, accents: Parameters<typeof soundAlikesOf>[2] = null) => soundAlikesOf(soundAlikeIndex(notes), of, accents).map((n) => n.id);

describe('words that sound the same', () => {
  const repair = thai('repair', 'ซ่อม', '/sɔm˥˩/');
  const fork = thai('fork', 'ส้อม', '/sɔm˥˩/');

  it('share their IPA, tone and length included', () => {
    const others = [thai('rice', 'ข้าว', '/kʰaːw˥˩/'), thai('news', 'ข่าว', '/kʰaːw˨˩/'), thai('enter', 'เข้า', '/kʰaw˥˩/')];
    expect(ids([repair, fork, ...others], repair)).toEqual(['fork']);
    for (const o of others) expect(ids([repair, fork, ...others], o)).toEqual([]);
  });

  it('are in one language, and are different words', () => {
    const spanish = note('es', { Entry: 'son', Pronunciation: '/sɔm˥˩/', Language: 'Spanish' });
    expect(ids([repair, spanish, thai('again', 'ซ่อม', '/sɔm˥˩/')], repair)).toEqual([]);
  });

  it("don't include a note with no pronunciation", () => {
    expect(ids([thai('a', 'ก', ''), thai('b', 'ข', '')], thai('a', 'ก', ''))).toEqual([]);
  });

  it('go by the kana reading in Japanese', () => {
    const share = ja('share', '分', 'ぶん');
    const sentence = ja('sentence', '文', 'ブン');
    expect(ids([share, sentence], share)).toEqual(['sentence']);
  });

  it('leave out a Japanese pair the accent dictionary says differ in pitch', () => {
    const chopsticks = ja('chopsticks', '箸', 'はし');
    const bridge = ja('bridge', '橋', 'はし');
    const accents = new Map([['箸', [{ reading: 'はし', accents: [1] }]], ['橋', [{ reading: 'はし', accents: [2] }]]]);
    expect(ids([chopsticks, bridge], chopsticks)).toEqual(['bridge']);
    expect(ids([chopsticks, bridge], chopsticks, accents)).toEqual([]);
  });

  it("keep a pair whose pitch only differs on the particle after it", () => {
    const day = ja('day', '日', 'ひ');
    const fire = ja('fire', '火', 'ひ');
    const edge = ja('edge', '端', 'はし');
    const bridge = ja('bridge', '橋', 'はし');
    const accents = new Map([['日', [{ reading: 'ひ', accents: [0] }]], ['火', [{ reading: 'ひ', accents: [1] }]], ['端', [{ reading: 'はし', accents: [0] }]], ['橋', [{ reading: 'はし', accents: [2] }]]]);
    expect(ids([day, fire], day, accents)).toEqual(['fire']);
    expect(ids([edge, bridge], edge, accents)).toEqual(['bridge']);
  });

  it('are named on the listening answer under the meaning, senses on one line', () => {
    const writing = note('w', { Entry: '文', Meaning: '1. sentence<br>2. writing' });
    const card = renderCard(ja('share', '分', 'ぶん'), 'audio');
    const marked = withSoundAlikes(card, 'audio', [writing]);
    const at = marked.back.blocks.findIndex((b) => b.role === 'soundAlikes');
    expect(marked.back.blocks[at - 1].role).toBe('gloss');
    expect(marked.back.blocks[at].rows).toEqual([{ label: '文', value: 'sentence; writing' }]);
    expect(marked.front).toBe(card.front);
    expect(withSoundAlikes(card, 'forward', [writing])).toBe(card);
  });
});
