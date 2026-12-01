import { afterEach, describe, expect, it } from 'vitest';
import { FRAMES, frameSaying, frameView, framesIn, builtinFrameIds, pointOnlyFrameIds } from '../../src/tools/frames';
import { applyUserFrames, frameCheckRequest, fromTyped, makeUserFrameId, mergeUserFrames, parseUserFrames, patternProblems, toTyped, userFrameProblems, type UserFrame } from '../../src/tools/userFrames';
import { DRILL_STEPS, FRAMES_STEPS, frameSections, skillDrafts, skillGroups } from '../../src/tools/skills';

const SEE: UserFrame = {
  id: 'u-want-to-see', theme: 'people', english: 'I want to see {}.', slot: ['person'], kind: 'statement',
  patterns: { th: { text: 'อยากเจอ_', roman: 'yàak jəəi _' } },
};
const taken = new Set(builtinFrameIds());

afterEach(() => applyUserFrames());

describe('userFrameProblems', () => {
  it('accepts a whole frame', () => {
    expect(userFrameProblems(SEE, taken)).toEqual([]);
  });
  it('names what is wrong, in plain sentences', () => {
    const bad = userFrameProblems({ ...SEE, id: 'want to see', theme: 'nope', english: 'I want to see.', slot: [], kind: 'maybe', patterns: {} }, taken);
    expect(bad.join(' ')).toMatch(/id is "u-"/);
    expect(bad.join(' ')).toMatch(/theme is one of/);
    expect(bad.join(' ')).toMatch(/English needs ___ once/);
    expect(bad.join(' ')).toMatch(/one to four kinds/);
    expect(bad.join(' ')).toMatch(/question or a statement/);
    expect(bad.join(' ')).toMatch(/at least one language/);
  });
  it('refuses an id the app or another frame already uses', () => {
    expect(userFrameProblems({ ...SEE, id: 'u-x' }, new Set([...taken, 'u-x']))[0]).toMatch(/already used/);
  });
  it('refuses a made-up kind of word, a repeated one, and a missing frame', () => {
    expect(userFrameProblems({ ...SEE, slot: ['person', 'person'] }, taken).join(' ')).toMatch(/each kind of word once/);
    expect(userFrameProblems({ ...SEE, slot: ['planet'] }, taken).join(' ')).toMatch(/from the list/);
    expect(userFrameProblems(null, taken)).toEqual(['The frame is missing.']);
  });
});

describe('patternProblems', () => {
  it('needs one gap, and in a language not in Latin letters the same gap in the romanization', () => {
    expect(patternProblems('th', { text: 'อยากเจอ_', roman: 'yàak jəəi _' })).toEqual([]);
    expect(patternProblems('th', { text: 'อยากเจอ', roman: 'yàak jəəi _' }).join(' ')).toMatch(/needs ___ once/);
    expect(patternProblems('th', { text: 'อยากเจอ__', roman: 'x _' }).join(' ')).toMatch(/needs ___ once/);
    expect(patternProblems('th', { text: 'อยากเจอ_' })).toEqual(['The romanization is missing.']);
    expect(patternProblems('ja', { text: '_に会いたい' })).toEqual(['The reading in kana is missing.']);
    expect(patternProblems('th', { text: 'อยากเจอ_', roman: 'no gap' }).join(' ')).toMatch(/same place/);
  });
  it('needs a language Franki has, and no em dash', () => {
    expect(patternProblems('xx', { text: '_' })[0]).toMatch(/not a language/);
    expect(patternProblems('es', { text: 'Quiero ver _' })).toEqual([]);
    expect(patternProblems('es', { text: 'Quiero — _' }).join(' ')).toMatch(/em dash/);
  });
  it('checks the overrides a pattern can carry', () => {
    expect(patternProblems('es', { text: '_', english: 'no gap', slot: ['x'], kind: 'maybe', verb: 'y' }).length).toBe(4);
  });
});

describe('parseUserFrames', () => {
  it('keeps the frames that pass and says what it left out', () => {
    const { frames, problems } = parseUserFrames({ frames: [SEE, { ...SEE, id: 'bad id' }, { ...SEE, id: 'go-to' }], patterns: { 'go-to': { th: { text: 'ไป_', roman: 'bpai _' }, xx: { text: '_' } }, nope: { th: { text: '_', roman: '_' } } } });
    expect(frames.frames.map((f) => f.id)).toEqual(['u-want-to-see']);
    expect(frames.patterns).toEqual({ 'go-to': { th: { text: 'ไป_', roman: 'bpai _' } } });
    expect(problems.length).toBe(4);
    expect(problems.join(' ')).toMatch(/bad id/);
    expect(problems.join(' ')).toMatch(/not one of the app's frames/);
  });
  it('reads anything that is not an object as no frames', () => {
    for (const v of [null, 5, 'x', [], undefined]) expect(parseUserFrames(v)).toEqual({ frames: { frames: [], patterns: {} }, problems: [] });
  });
  it('drops fields it does not know, so an edited value cannot carry anything in', () => {
    const { frames } = parseUserFrames({ frames: [{ ...SEE, extra: 1, patterns: { th: { ...SEE.patterns.th, evil: 1 } } }] });
    expect(frames.frames[0]).not.toHaveProperty('extra');
    expect(frames.frames[0].patterns.th).toEqual(SEE.patterns.th);
  });
  it('does not let two frames share an id', () => {
    expect(parseUserFrames({ frames: [SEE, SEE] }).frames.frames).toHaveLength(1);
  });
});

describe('makeUserFrameId', () => {
  it('makes an id from the English, and a different one when it is taken', () => {
    expect(makeUserFrameId('I want to see {}.', taken)).toBe('u-i-want-to-see');
    expect(makeUserFrameId('Où est ___?', taken)).toBe('u-ou-est');
    expect(makeUserFrameId('I want to see {}.', new Set(['u-i-want-to-see', 'u-i-want-to-see-2']))).toBe('u-i-want-to-see-3');
    expect(makeUserFrameId('{}', taken)).toBe('u-frame');
    expect(makeUserFrameId('x'.repeat(80) + ' {}', taken).length).toBeLessThanOrEqual(40);
    expect(userFrameProblems({ ...SEE, id: makeUserFrameId('I want to see {}.', taken) }, taken)).toEqual([]);
  });
});

describe('typing and showing a frame', () => {
  it('swaps ___ and what is stored', () => {
    expect(fromTyped('I want to see ___.', '{}')).toBe('I want to see {}.');
    expect(fromTyped('อยากเจอ___', '_')).toBe('อยากเจอ_');
    expect(toTyped('I want to see {}.')).toBe('I want to see ___.');
    expect(toTyped('อยากเจอ_')).toBe('อยากเจอ___');
  });
});

describe('applyUserFrames', () => {
  it('adds the frame to every list that holds the frames, and the app\'s own come back when it is cleared', () => {
    const before = FRAMES.length;
    const stepsBefore = FRAMES_STEPS.length;
    const drillBefore = DRILL_STEPS.length;
    applyUserFrames({ frames: [SEE], patterns: { 'go-to': { ja: { text: '_へ行く', roman: '_へいく' } } } });
    expect(FRAMES.length).toBe(before + 1);
    expect(FRAMES.at(-1)).toMatchObject({ id: 'u-want-to-see', user: true });
    expect(frameSaying('th', 'u-want-to-see')?.english).toBe('I want to see {}.');
    expect(FRAMES_STEPS.some((s) => s.id === 'frames-th-u-want-to-see' && s.title === 'I want to see ___.' && s.theme === 'people')).toBe(true);
    expect(FRAMES_STEPS.length).toBe(stepsBefore + 1);
    expect(DRILL_STEPS.length).toBe(drillBefore + 1);
    // The owner's pattern replaces a language the frame lacked, and its card is written with the others of its theme.
    expect(frameSaying('ja', 'go-to')?.pattern.text).toBe('_へ行く');
    expect(skillDrafts('th', 'Thai', ['frames-people']).some((d) => d.tags.includes('skill::drill::frames-th-u-want-to-see'))).toBe(true);
    expect(frameSections('th', []).find((s) => s.id === 'people')!.rows.map((r) => r.title)).toContain('I want to see ___.');
    expect(skillGroups('th').find((g) => g.id === 'frames-people')!.count).toBe(frameSections('th', []).find((s) => s.id === 'people')!.rows.length);
    applyUserFrames();
    expect(FRAMES.length).toBe(before);
    expect(FRAMES_STEPS.length).toBe(stepsBefore);
    expect(DRILL_STEPS.length).toBe(drillBefore);
    expect(frameSaying('ja', 'go-to')?.pattern.text).toBe('_に行きたいです');
  });
  it('replaces an app pattern in a language it has', () => {
    applyUserFrames({ frames: [], patterns: { 'go-to': { th: { text: 'ขอไป_', roman: 'khǎaw bpai _' } } } });
    expect(frameView('th', { frame: 'go-to', filler: { id: '1', text: 'ตลาด', roman: 'dtà-làat', meaning: 'market', categories: ['place'] } })?.text).toBe('ขอไปตลาดครับ');
    expect(framesIn('th').length).toBe(FRAMES.length - pointOnlyFrameIds().filter((id) => !frameSaying('th', id)).length);
  });
  it('merges without changing what it was given', () => {
    const merged = mergeUserFrames({ frames: [SEE], patterns: {} });
    expect(merged.frames.at(-1)?.id).toBe('u-want-to-see');
    expect(SEE.patterns.th?.text).toBe('อยากเจอ_');
  });
});

describe('how the English words the slot, and which form of the word', () => {
  const base = { id: 'u-test', theme: 'grammar', english: "I'm {}.", slot: ['action'], kind: 'statement', verb: true, patterns: { th: { text: 'กำลัง_', roman: 'gam-lang _' } } };
  const ok = (extra: Record<string, unknown>) => userFrameProblems({ ...base, ...extra }, new Set());

  it('takes a form of English and refuses an unknown one', () => {
    expect(ok({ inflect: 'gerund' })).toEqual([]);
    expect(ok({ inflect: 'plural' }).join(' ')).toMatch(/inflect is one of/);
  });
  it("takes a form of a verb in a language whose notes have forms, by that language's own labels", () => {
    const ja = { text: '_ています', roman: '_ています', form: 'te-form · plain' };
    expect(patternProblems('ja', ja)).toEqual([]);
    expect(patternProblems('ja', { ...ja, form: 'dictionary' }).join(' ')).toMatch(/form is one of/);
    expect(patternProblems('th', { text: 'x_', roman: 'x _', form: 'te-form · plain' }).join(' ')).toMatch(/form is only for a language whose verb notes have forms/);
    expect(patternProblems('ru', { text: 'Он уже _', roman: 'On uzhe _', form: 'past · он' })).toEqual([]);
    expect(patternProblems('ru', { text: 'Он уже _', roman: 'On uzhe _', form: 'preterite · yo' }).join(' ')).toMatch(/^form is one of: present · я/);
  });
  it("lets a pattern be practice for a grammar point of its own language, and keeps it when stored", () => {
    const ru = { text: 'Он уже _', roman: 'On uzhe _', form: 'past · он', point: 'ru.past' };
    expect(patternProblems('ru', ru)).toEqual([]);
    expect(patternProblems('ru', { ...ru, later: true })).toEqual([]);
    expect(patternProblems('ru', { ...ru, point: 'pl.past' }).join(' ')).toMatch(/point is one of this language's grammar points: ru\./);
    expect(patternProblems('ru', { ...ru, point: 'ru.nope' }).join(' ')).toMatch(/grammar points/);
    expect(patternProblems('ru', { text: 'Он _', roman: 'On _', later: true })).toEqual(['later is yes or no, and only with a point.']);
    const { frames } = parseUserFrames({ frames: [{ ...base, id: 'u-he-already', patterns: { ru: { ...ru, later: true } } }] });
    expect(frames.frames[0].patterns.ru).toEqual({ ...ru, later: true });
  });
  it('reads a frame saved with the old participle flag as the participle form', () => {
    const { frames } = parseUserFrames({ frames: [{ ...base, participle: true }] });
    expect(frames.frames[0].inflect).toBe('participle');
  });
});

describe('what Claude is asked about a pattern', () => {
  it('sends the pattern and the English as typed, with the kinds of word that fill the gap', () => {
    expect(frameCheckRequest('th', ' Can I have ___? ', ' ขอ___หน่อย ', ['food', 'thing'])).toEqual({
      kind: 'frame', language: 'th', attempt: 'ขอ___หน่อย', english: 'Can I have ___?', meaning: 'food and drink, thing',
    });
    expect(frameCheckRequest('th', 'Hi ___.', 'สวัสดี___', [])?.meaning).toBe('any word');
  });
  it('asks nothing until both have their gap once', () => {
    expect(frameCheckRequest('th', 'Can I have ___?', 'ขอหน่อย', ['food'])).toBeUndefined();
    expect(frameCheckRequest('th', 'Can I have it?', 'ขอ___หน่อย', ['food'])).toBeUndefined();
    expect(frameCheckRequest('th', 'Can I have ___?', 'ขอ___หน่อย___', ['food'])).toBeUndefined();
  });
});
