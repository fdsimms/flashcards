import { describe, expect, it } from 'vitest';
import type { Note } from '../../src/core/types';
import { KEEP_FILLERS, builtinFrames, fillersFor, frameQuestionKey, frameSaying, framesIn, oddFrames, oddTag, type FrameFiller, type FrameQuestion } from '../../src/tools/frames';
import { framesOfPoint, pointFrames, pointSentences } from '../../src/tools/grammarCards';
import { hasSentenceWords, insteadOf, withoutOdd } from '../../src/tools/oddSentence';
import { drawRound, drillStep, fillerOf, questionKey, type DrillQuestion } from '../../src/tools/skills';
import { EVERY_FRAME_FILLERS } from '../support/frameFillers';

/** A seeded random, so a draw is the same every run. */
const seeded = (seed: number) => { let state = seed; return () => { state = (state * 16807) % 2147483647; return state / 2147483647; }; };
const place = (id: string): FrameFiller => ({ id, text: `ที่${id}`, roman: id, meaning: id, categories: ['place'], noun: 'count' });
const PLACES = ['bank', 'market', 'station', 'hotel', 'beach'].map(place);
const goTo = drillStep('frames-th-go-to')!;
const asked = (id: string): FrameQuestion => ({ frame: 'go-to', filler: PLACES.find((p) => p.id === id)! });
const note = (tags: string[]): Note => ({ id: 'n1', deck: 'Thai', model: 'Omnilanguage', tags, fields: { Entry: 'ธนาคาร', Meaning: 'bank', Language: 'thai' } }) as Note;

describe('a sentence the learner said is odd', () => {
  it('is a tag on the note, read back in any case', () => {
    expect(oddTag('go-to')).toBe('odd::go-to');
    expect(oddFrames(['cat::place', 'odd::go-to', 'Odd::Where-Is', 'odd::', 'oddity'])).toEqual(['go-to', 'where-is']);
    // An id in capitals would never match the tag it made.
    for (const f of builtinFrames().frames) expect(oddFrames([oddTag(f.id)])).toEqual([f.id]);
  });

  it('leaves the word out of that sentence and no other', () => {
    const bank = (tags: string[]) => fillerOf(note(['cat::place', 'en::count', ...tags]), 'th')!;
    const fits = (f: FrameFiller, frame: string) => fillersFor([f], frameSaying('th', frame)!).length === 1;
    expect(fits(bank([]), 'go-to')).toBe(true);
    expect(fits(bank(['odd::go-to']), 'go-to')).toBe(false);
    expect(fits(bank(['odd::go-to']), 'where-is')).toBe(true);
    expect(bank([]).odd).toBeUndefined();
  });

  it('matches what the tag will do before it is saved', () => {
    const left = withoutOdd(PLACES, asked('bank'));
    expect(fillersFor(left, frameSaying('th', 'go-to')!).map((f) => f.id)).toEqual(['market', 'station', 'hotel', 'beach']);
    expect(PLACES[0].odd).toBeUndefined();
  });

  it('gives its place to another of the sentence\'s words, one not asked lately while there is one', () => {
    const recent = ['market', 'station', 'hotel'].map((id) => frameQuestionKey(asked(id)));
    for (let s = 1; s <= 20; s++) {
      const to = insteadOf(asked('bank'), { step: goTo, language: 'th', fillers: PLACES }, [{ kind: 'frame', ...asked('bank') }], recent, seeded(s));
      expect(questionKey(to!)).toBe('go-to:beach');
    }
  });

  it('gives its place to nothing when too few words are left, as the card then shows with no sentence', () => {
    const three = PLACES.slice(0, KEEP_FILLERS);
    expect(hasSentenceWords(goTo, 'th', three)).toBe(true);
    expect(insteadOf(asked('bank'), { step: goTo, language: 'th', fillers: three }, [], [])).toBeUndefined();
  });

  it('gives its place on a grammar card to a sentence the round does not have', () => {
    let checked = 0;
    for (const { point } of pointFrames('th')) {
      const step = drillStep(`grammar-${point}`);
      if (!step) continue;
      const left = framesOfPoint('th', point, false).reduce((n, id) => n + fillersFor(EVERY_FRAME_FILLERS, frameSaying('th', id)!).length, 0);
      const round = drawRound(step, seeded(3), 'th', undefined, [], [], EVERY_FRAME_FILLERS);
      const odd = round[1] as DrillQuestion & { kind: 'frame' };
      if (left < 20 || odd?.kind !== 'frame' || odd.filler.id.startsWith('name:')) continue;
      const to = insteadOf(odd, { step, language: 'th', fillers: EVERY_FRAME_FILLERS }, round, [], seeded(5));
      expect(round.map(questionKey), point).not.toContain(questionKey(to!));
      expect(framesOfPoint('th', point, false), point).toContain((to as FrameQuestion).frame);
      checked++;
    }
    expect(checked).toBeGreaterThan(2);
  });

  it('counts a grammar card\'s words the way the card is kept running', () => {
    const { point } = pointFrames('th')[0];
    const step = drillStep(`grammar-${point}`)!;
    const words = EVERY_FRAME_FILLERS.filter((f) => framesOfPoint('th', point, false).some((id) => fillersFor([f], frameSaying('th', id)!).length));
    expect(pointSentences('th', point, words).have).toBeGreaterThanOrEqual(KEEP_FILLERS);
    expect(hasSentenceWords(step, 'th', words)).toBe(true);
    expect(hasSentenceWords(step, 'th', [])).toBe(false);
  });

  it('can be said of a sentence in every language', () => {
    for (const language of ['th', 'ja', 'pl', 'es', 'de', 'fr', 'el', 'nb'] as const) {
      const saying = framesIn(language).find((s) => !s.pattern.names && fillersFor(EVERY_FRAME_FILLERS, s).length > 1)!;
      const [first, ...rest] = fillersFor(EVERY_FRAME_FILLERS, saying);
      expect(fillersFor(withoutOdd(EVERY_FRAME_FILLERS, { frame: saying.frame.id, filler: first }), saying).map((f) => f.id), language).toEqual(rest.map((f) => f.id));
    }
  });
});
