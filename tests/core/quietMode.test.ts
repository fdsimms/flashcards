import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { needsSound, parseQuiet, quietActive, quietEndsText, quietEnd, quietHeldIds, quietHolds, startQuiet } from '../../src/core/quietMode';
import { frontIsOnlyHeard } from '../../src/core/template';
import type { NoteType } from '../../src/core/types';
import { DRILL_STEPS } from '../../src/tools/skills';
import { NOW, omniNote } from '../support/fixtures';

const H = 4;
const cards = makeCards({ ...omniNote({ GenerateReverse: 'y', GenerateAudioCard: 'y' }), id: 'w' }, NOW);

describe('quietEnd', () => {
  it('ends an hour or three hours from now', () => {
    expect(quietEnd('hour', NOW, H)).toEqual(new Date(2026, 10, 11, 13, 0));
    expect(quietEnd('three-hours', NOW, H)).toEqual(new Date(2026, 10, 11, 15, 0));
  });
  it('ends "until tomorrow" at the next study day, not midnight', () => {
    expect(quietEnd('tomorrow', NOW, H)).toEqual(new Date(2026, 10, 12, 4, 0));
    // At 1 AM it is still the previous study day, so it ends that same morning's 4 AM.
    expect(quietEnd('tomorrow', new Date(2026, 10, 12, 1, 0), H)).toEqual(new Date(2026, 10, 12, 4, 0));
  });
  it('has no end when it stays on until turned off', () => {
    expect(quietEnd('manual', NOW, H)).toBeUndefined();
    expect(startQuiet('manual', NOW, H)).toEqual({ choice: 'manual' });
  });
});

describe('quietActive', () => {
  it('is off with no setting, on until its end, and off after it', () => {
    expect(quietActive(null, NOW)).toBe(false);
    const prefs = startQuiet('hour', NOW, H);
    expect(quietActive(prefs, new Date(2026, 10, 11, 12, 59))).toBe(true);
    expect(quietActive(prefs, new Date(2026, 10, 11, 13, 0))).toBe(false);
  });
  it('stays on with no end until it is turned off', () => {
    expect(quietActive({ choice: 'manual' }, new Date(2030, 0, 1))).toBe(true);
  });
});

describe('what is set aside', () => {
  const notes = new Map([['w', { tags: [], fields: {}, model: 'Omnilanguage' }]]);
  const types = new Map<string, NoteType>();
  it('holds only the listening cards, only while it is on', () => {
    expect([...quietHeldIds(cards, notes, types, true)]).toEqual(['w:audio']);
    expect(quietHeldIds(cards, notes, types, false).size).toBe(0);
    expect(quietHeldIds(undefined, notes, types, true).size).toBe(0);
    expect(cards.map((c) => quietHolds(c, notes.get(c.noteId), types, true))).toEqual(cards.map((c) => c.kind === 'audio'));
    // A card whose note isn't loaded is judged by its kind alone.
    expect(cards.map((c) => quietHolds(c, undefined, types, true))).toEqual(cards.map((c) => c.kind === 'audio'));
  });
  it('holds a skill card whose questions are only heard, and no other skill card', () => {
    const note = (step: string) => ({ tags: ['skill', `skill::drill::${step}`, 'skill::lang::pl'], fields: {}, model: 'Basic' });
    const heard = (step: string) => quietHolds({ kind: 'forward' }, note(step), types, true);
    expect(DRILL_STEPS.filter((s) => heard(s.id)).map((s) => s.id)).toEqual(DRILL_STEPS.filter((s) => s.group === 'hearing' || s.group === 'listening' || 'ear' in s).map((s) => s.id));
    expect(heard('numbers-ear')).toBe(true);
    // A picture's answers can be typed, and its words are read.
    expect(heard('picture-th')).toBe(false);
    // Someone's line is read as well as heard, and the reply is typed.
    expect([heard('listening-pl-family'), heard('replying-pl-family')]).toEqual([true, false]);
    expect(quietHolds({ kind: 'forward' }, note('numbers-ear'), types, false)).toBe(false);
    // The tag alone doesn't make a word's note a skill card.
    expect(quietHolds({ kind: 'forward' }, { tags: ['skill::drill::numbers-ear'], fields: {}, model: 'Basic' }, types, true)).toBe(false);
  });
});

describe('parseQuiet', () => {
  it('reads what was saved and treats anything else as off', () => {
    const prefs = startQuiet('three-hours', NOW, H);
    expect(parseQuiet(JSON.stringify(prefs))).toEqual(prefs);
    expect(parseQuiet(null)).toBeNull();
    expect(parseQuiet('nope')).toBeNull();
    expect(parseQuiet('{"choice":"forever"}')).toBeNull();
    expect(parseQuiet('{"choice":"hour","until":"not a date"}')).toBeNull();
  });
});

describe('quietEndsText', () => {
  it('says how long is left', () => {
    expect(quietEndsText(startQuiet('three-hours', NOW, H), new Date(2026, 10, 11, 13, 0))).toBe('for 2 more hours');
    expect(quietEndsText(startQuiet('hour', NOW, H), new Date(2026, 10, 11, 12, 30))).toBe('for 30 more minutes');
    expect(quietEndsText(startQuiet('hour', NOW, H), new Date(2026, 10, 11, 12, 59))).toBe('for 1 more minute');
    expect(quietEndsText(startQuiet('tomorrow', NOW, H), NOW)).toBe('until tomorrow');
    expect(quietEndsText({ choice: 'manual' }, NOW)).toBe('until you turn it off');
  });
});

describe('needsSound', () => {
  it('names the Practice tools that are nothing without sound', () => {
    expect(needsSound('hearing')).toBe(true);
    expect(needsSound('ear')).toBe(true);
    expect(needsSound('talk')).toBe(true);
    expect(needsSound('numbers')).toBe(false);
    expect(needsSound('read')).toBe(false);
  });
});

describe('a card whose front is only a sound', () => {
  const morse: NoteType = {
    name: 'Morse', kind: 'normal', fields: ['Meaning', 'Sound'], css: '',
    templates: [
      { ord: 0, name: 'Meaning to code', front: 'In morse code, what is: {{Meaning}}', back: '{{Sound}}' },
      { ord: 1, name: 'Code to meaning', front: 'What is the meaning of this morse code?<br>{{Sound}}', back: '{{Meaning}}' },
    ],
  };
  const types = new Map([['Morse', morse]]);
  const note = { tags: [], model: 'Morse', fields: { Meaning: 'A', Sound: '[sound:a.mp3]' } };
  it('is set aside, though the template has words of its own, and its sibling with words to read is not', () => {
    expect(quietHolds({ kind: 't0' }, note, types, true)).toBe(false);
    expect(quietHolds({ kind: 't1' }, note, types, true)).toBe(true);
    expect(quietHolds({ kind: 't1' }, note, types, false)).toBe(false);
  });
  it('is told by the fields the front fills in', () => {
    expect(frontIsOnlyHeard('{{Word}} {{Audio}}', { Word: 'kot', Audio: '[sound:k.mp3]' })).toBe(false);
    expect(frontIsOnlyHeard('{{Word}} {{Audio}}', { Word: '', Audio: '<div>[sound:k.mp3]</div>' })).toBe(true);
    expect(frontIsOnlyHeard('{{tts pl_PL:Word}}', { Word: 'kot' })).toBe(true);
    expect(frontIsOnlyHeard('{{Picture}}{{Audio}}', { Picture: '<img src="k.jpg">', Audio: '[sound:k.mp3]' })).toBe(false);
    expect(frontIsOnlyHeard('{{Clip}}', { Clip: '[sound:k.mp4]' })).toBe(false);
    expect(frontIsOnlyHeard('{{#Hint}}{{Hint}}{{/Hint}}{{Audio}}', { Hint: '', Audio: '[sound:k.mp3]' })).toBe(true);
    expect(frontIsOnlyHeard('{{Word}}', { Word: 'kot', Audio: '[sound:k.mp3]' })).toBe(false);
  });
});
