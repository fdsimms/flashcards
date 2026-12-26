import { afterEach, describe, expect, it } from 'vitest';
import { objectElsewhere, OWN_OBJECT } from '../../src/tools/oddPairs';
import { ROMAN_LANGUAGES } from '../../src/tools/userFrames';
import { ALSO_FORM_LABELS, BUILTIN_PATTERNS, FRAME_PATTERNS, formsAsked, linesFor, PLURAL_FORM, frameById, frameView, GAP, patternForms, setSpeakerForms, type FrameFiller, type FramePattern } from '../../src/tools/frames';
import { drillAnswer, fillerOf, heardRight } from '../../src/tools/skills';
import type { Note } from '../../src/core/types';
import type { Language } from '../../src/reader/api';

const noun = (text: string, meaning: string, over: Partial<FrameFiller> = {}): FrameFiller => ({ id: text, text, meaning, categories: ['thing'], noun: 'count', ...over });
const verb = (text: string, meaning: string, over: Partial<FrameFiller> = {}): FrameFiller => ({ id: text, text, meaning, categories: ['action'], ...over });
const BOAT = noun('เรือ', 'boat', { roman: 'ruea' });
const EAT = verb('กิน', 'to eat', { roman: 'gin' });
const WAIT = verb('รอ', 'to wait', { roman: 'raaw' });

afterEach(() => setSpeakerForms(null));

describe('the other ways to say a frame', () => {
  for (const [language, patterns] of Object.entries(BUILTIN_PATTERNS) as [Language, Record<string, FramePattern>][]) {
    it(`${language}: each has one gap, a romanization where the pattern has one, and says something the others don't`, () => {
      for (const [id, p] of Object.entries(patterns)) {
        const english = p.english ?? frameById(id)!.english;
        const said = (s: Pick<FramePattern, 'text' | 'genders' | 'speakers' | 'withObject' | 'last'>, form: string | null | undefined) => JSON.stringify([s.text, s.genders, s.speakers, s.withObject, s.last, form]);
        const seen = new Set([said(p, p.form)]);
        for (const a of p.also ?? []) {
          const at = `${language} ${id}: ${a.text}`;
          for (const s of [a, ...Object.values(a.genders ?? {}), ...Object.values(a.speakers ?? {}), ...(a.withObject ? [a.withObject] : []), ...(a.last ? [a.last] : [])]) {
            expect(s.text.split(GAP).length, `${at} text`).toBe(2);
            if (ROMAN_LANGUAGES.includes(language)) expect(s.roman?.split(GAP).length, `${at} roman`).toBe(2);
            else expect(s.roman, at).toBeUndefined();
          }
          if (a.form) expect([...patternForms(language), ...(ALSO_FORM_LABELS[language] ?? [])], at).toContain(a.form);
          // A verb that takes an object is said with its pronoun, or this way to say it would never be listed for one.
          if (p.withObject && !OWN_OBJECT.test(english) && !objectElsewhere(english)) expect(a.withObject, at).toBeTruthy();
          const key = said(a, a.form === undefined ? p.form : a.form ?? undefined);
          expect(seen.has(key), `${at} is there twice`).toBe(false);
          seen.add(key);
        }
      }
    });
  }

  it('are whole sentences with the same word in them, romanized, with the polite ending', () => {
    expect(frameView('th', { frame: 'looking-for', filler: BOAT })).toMatchObject({
      text: 'หาเรืออยู่ครับ',
      also: [{ text: 'กำลังหาเรืออยู่ครับ', roman: 'gam-lang hǎa ruea yùu khráp' }, { text: 'กำลังหาเรือครับ', roman: 'gam-lang hǎa ruea khráp' }],
    });
  });

  it('end as their own kind of sentence does: a request takes ค่ะ where the question beside it takes คะ', () => {
    const view = frameView('th', { frame: 'could-you', filler: WAIT }, 'kha')!;
    expect([view.text, ...view.also.map((p) => p.text)]).toEqual(['รอหน่อยได้ไหมคะ', 'รอได้ไหมคะ', 'ช่วยรอหน่อยค่ะ']);
  });

  it('end in นะคะ, not นะค่ะ, after นะ', () => {
    const view = frameView('th', { frame: 'okay-then', filler: WAIT }, 'kha')!;
    expect([view.text, ...view.also.map((p) => p.text)]).toEqual(['รอนะคะ', 'จะรอนะคะ']);
  });

  it('leave out one the word does not fit', () => {
    const can = (v: FrameFiller) => frameView('th', { frame: 'can', filler: v })!.also.map((p) => p.text);
    expect(can(verb('ว่ายน้ำ', 'to swim', { roman: 'wâai-náam' }))).toEqual(['ว่ายน้ำเป็นครับ']);
    expect(can(EAT)).toEqual([]);
  });

  it("have their forms read from a note, as the frame's own are", () => {
    for (const [language, patterns] of Object.entries(FRAME_PATTERNS) as [Language, Record<string, FramePattern>][]) {
      const listed = [...new Set(Object.values(patterns).flatMap(formsAsked))].filter((l) => l !== PLURAL_FORM);
      if (!listed.length) continue;
      // An ending each made form can be made from (`DERIVED_FORMS`).
      const ending = (l: string) => (/^desire/.test(l) ? 'たい' : /^(potential|causative)/.test(l) ? 'る' : /^negative/.test(l) ? 'くない' : l === 'polite · present' ? 'ます' : '');
      const lines = [...new Set(listed.flatMap(linesFor))].filter((l) => linesFor(l).length === 1).map((l) => `${l}: か${ending(l)}`);
      const note = { id: language, deck: 'x', tags: ['cat::action'], fields: { Entry: 'か', Meaning: 'to x', Forms: lines.join('\n') } } as unknown as Note;
      const forms = fillerOf(note, language)!.forms!;
      expect(listed.filter((l) => !forms[l] && l !== 'before a noun · plain'), language).toEqual([]);
    }
  });

  it("give a Japanese verb's potential for \"can\", made from the note's one line of it", () => {
    const read = (Entry: string, Meaning: string, KanaReading: string, Forms: string) =>
      fillerOf({ id: Entry, deck: 'Japanese', tags: ['cat::action'], fields: { Entry, Meaning, KanaReading, Forms } } as unknown as Note, 'ja')!;
    const said = (frame: string, filler = read('読む', 'to read', 'よむ', 'potential · plain: 読める / よめる')) => frameView('ja', { frame, filler })!;
    expect(said('can').also).toMatchObject([{ text: '読めます', roman: 'よめます' }]);
    expect(said('cannot').also).toMatchObject([{ text: '読めません', roman: 'よめません' }]);
    expect(said('so-i-can', read('旅行する', 'to travel', 'りょこうする', 'potential · plain: 旅行できる / りょこうできる')).also).toMatchObject([{ text: '旅行できるように貯金しています', roman: 'りょこうできるようにちょきんしています' }]);
  });

  it('are none where the app teaches one way', () => {
    expect(frameView('th', { frame: 'like', filler: BOAT })!.also).toEqual([]);
  });

  it('count as right when spoken, and are listed with the answer', () => {
    const q = { kind: 'frame' as const, frame: 'looking-for', filler: BOAT };
    expect(drillAnswer(q, 'th')!.also).toHaveLength(2);
    expect(heardRight(q, 'กำลังหาเรือครับ', 'th')).toBe(true);
    expect(heardRight(q, 'ไม่หาเรือครับ', 'th')).toBe(false);
  });
});
