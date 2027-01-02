import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../src/reader/api';
import { BEFORE_MAX, didItText, isScene, lastDoneText, parseSceneHistory, pastOf, pastScene, rightShort, rightText, sceneSections, SCENES_KEPT, withRight, withScene, type PastScene } from '../../src/reader/sceneHistory';
import { ageText, conversationOf, startAgain, startChat, startFriendChat, startPictureChat, tryAgain, withMine, withTheirs } from '../../src/reader/situations';

const roles = { you: 'a customer', them: 'the vendor', name: 'Noi', gender: 'female' as const };
const turn = (line: string, over: Partial<SituationTurn> = {}): SituationTurn => ({ line, english: 'x', words: [], unknown: [], done: false, audio: null, ...over });
const line = (index: number, verdict: 'right' | 'wrong') => ({ index, verdict: verdict as never, corrected: '', note: '' });
const past = (scene: string, over: Partial<PastScene> = {}): PastScene =>
  ({ language: 'th', scene, at: new Date(2026, 11, 20, 12).getTime(), right: 2, asked: 4, roles, last: [], before: [], ...over });
const H = 4;

describe('a scene done', () => {
  const chat = withMine(withTheirs(startChat('th', 'Ordering street food'), turn('รับอะไรดีคะ', { roles })), 'ขอกุ้งครับ');

  it('is kept with who was in it, how it went and how many lines were right', () => {
    expect(pastOf(chat, { lines: [line(1, 'right'), line(3, 'wrong')] }, 7)).toEqual({
      language: 'th', scene: 'Ordering street food', at: 7, right: 1, asked: 2, roles, before: [],
      last: [{ speaker: 'them', text: 'รับอะไรดีคะ' }, { speaker: 'you', text: 'ขอกุ้งครับ' }],
    });
    expect(pastOf(startChat('th', 'x'), { lines: [] }, 7)).toBeNull();
  });

  it('is one to do again unless it was Just talk or a rehearsal', () => {
    expect(isScene(chat)).toBe(true);
    expect(isScene(startFriendChat('th', [], false))).toBe(false);
    expect(isScene(startPictureChat('th', { things: [{ thing: 'cat' }] }))).toBe(false);
    expect(isScene(startChat('th', 'x', undefined, []))).toBe(false);
    expect(isScene(startChat('th', 'x', undefined, undefined, undefined, 'tutor'))).toBe(false);
    // Only the lines since the point it was picked up from were checked, so the first time stands.
    expect(isScene(tryAgain(chat, 1, { lines: [] })!)).toBe(false);
    expect(isScene(tryAgain(chat, 1, null)!)).toBe(true);
  });

  it('replaces the time before, however it was typed, and goes to the top of its language', () => {
    const all = withScene([past('At the gym'), past('ordering  Street food', { at: 1 }), past('At the gym', { language: 'pl' })], past('Ordering street food'));
    expect(all.map((p) => [p.language, p.scene])).toEqual([['th', 'Ordering street food'], ['th', 'At the gym'], ['pl', 'At the gym']]);
    expect(pastScene(all, 'th', 'AT THE GYM')?.scene).toBe('At the gym');
    expect(pastScene(all, 'de', 'At the gym')).toBeUndefined();
  });

  it('counts its lines right again once one was said to be no mistake, unless it was done again since', () => {
    const lines = [{ ...line(1, 'wrong'), dismissed: true }, line(3, 'right'), line(5, 'wrong')];
    const all = [past('At the gym', { at: 5, right: 1 }), past('At the market', { at: 6, right: 1 })];
    expect(withRight(all, 5, { lines }).map((p) => p.right)).toEqual([2, 1]);
    expect(withRight(all, 4, { lines })).toEqual(all);
  });

  it('drops the oldest past the most kept, and only in its own language', () => {
    let all: PastScene[] = [past('Polish one', { language: 'pl' })];
    for (let i = 0; i <= SCENES_KEPT; i++) all = withScene(all, past(`Scene ${i}`));
    expect(all).toHaveLength(SCENES_KEPT + 1);
    expect(pastScene(all, 'th', 'Scene 0')).toBeUndefined();
    expect(pastScene(all, 'pl', 'Polish one')).toBeDefined();
  });
});

describe('doing it again', () => {
  it('keeps the person, sends last time on the first turn only, and then what is different', () => {
    const before = past('Ordering street food', { last: [{ speaker: 'them', text: 'รับอะไรดีคะ' }], before: ['It cost more.'] });
    let chat = startAgain(before);
    expect(conversationOf(chat)).toMatchObject({ scene: 'Ordering street food', roles, lines: [], again: { last: before.last, before: ['It cost more.'], changed: '' } });
    chat = withMine(withTheirs(chat, turn('สวัสดีค่ะ', { changed: 'The shrimp has run out.' })), 'ขอกุ้งครับ');
    expect(chat.roles).toEqual(roles);
    expect(conversationOf(chat).again).toEqual({ last: [], before: [], changed: 'The shrimp has run out.' });
    expect(pastOf(chat, { lines: [] }, 9)?.before).toEqual(['It cost more.', 'The shrimp has run out.']);
  });

  it('sends nothing about it for a scene done the first time', () => {
    expect(conversationOf(startChat('th', 'x'))).not.toHaveProperty('again');
  });

  it('keeps only the latest differences, as many as the server takes', () => {
    const chat = withTheirs(startAgain(past('x', { before: Array.from({ length: BEFORE_MAX }, (_, i) => `${i}`) })), turn('a', { changed: 'new' }));
    expect(pastOf(chat, { lines: [] }, 9)?.before).toEqual([...Array.from({ length: BEFORE_MAX - 1 }, (_, i) => `${i + 1}`), 'new']);
  });
});

describe('the list', () => {
  const scenes = [{ name: 'At the pharmacy', trip: true }, { name: 'Ordering street food', trip: true }, { name: 'Talking about work', trip: false }];

  it('puts the ones done first, typed ones too, and the rest by whether they are for a trip', () => {
    const history = [past('Returning a shirt'), past('ordering street food'), past('At the pharmacy', { language: 'pl' })];
    const shown = sceneSections(scenes, history, 'th');
    expect(shown.again.map((p) => p.scene)).toEqual(['Returning a shirt', 'ordering street food']);
    expect(shown.trip).toEqual(['At the pharmacy']);
    expect(shown.everyday).toEqual(['Talking about work']);
  });

  it('says when, in study days, and how many lines were right', () => {
    const now = new Date(2026, 11, 23, 9);
    expect(lastDoneText(past('x'), now, H)).toBe('Last done Sunday');
    expect(didItText(past('x'), now, H)).toBe('You did it Sunday.');
    expect(didItText(past('x', { at: new Date(2026, 11, 23, 1).getTime() }), now, H)).toBe('You did it yesterday.');
    expect(lastDoneText(past('x', { at: new Date(2026, 11, 23, 8).getTime() }), now, H)).toBe('Last done today');
    expect(lastDoneText(past('x', { at: new Date(2026, 11, 3, 8).getTime() }), now, H)).toBe('Last done Dec 3');
    expect(didItText(past('x', { at: new Date(2026, 11, 3, 8).getTime() }), now, H)).toBe('You did it on Dec 3.');
    expect(rightShort(past('x'))).toBe('2 of 4 right');
    expect(rightText(past('x'))).toBe('2 of 4 lines were right.');
    expect(rightText(past('x', { right: 1, asked: 1 }))).toBe('1 of 1 line was right.');
    expect(rightShort(past('x', { asked: 0 }))).toBeUndefined();
  });
});

describe('reading it back', () => {
  it('leaves out what it cannot read, and keeps the rest as it was', () => {
    const good = past('x', { last: [{ speaker: 'you', text: 'ขอ' }], before: ['a'] });
    expect(parseSceneHistory(JSON.parse(JSON.stringify([good, null, 3, { ...good, roles: null }, { ...good, scene: '' }])))).toEqual([good]);
    expect(parseSceneHistory(null)).toEqual([]);
    expect(parseSceneHistory([{ ...good, last: 'x', before: [1] }])).toEqual([{ ...good, last: [], before: [] }]);
  });
});

describe('how old the other person is', () => {
  it('is said beside the learner', () => {
    expect(ageText({ ...roles, age: 'older' })).toBe('older than you');
    expect(ageText({ ...roles, age: '' })).toBe('');
    expect(ageText(roles)).toBe('');
  });

  it('is kept with a scene done, for the same person next time', () => {
    const kept = { language: 'es', scene: 'Bakery', at: 1, roles: { ...roles, age: 'younger' } };
    expect(parseSceneHistory([kept])[0].roles.age).toBe('younger');
  });
});
