import { describe, expect, it } from 'vitest';
import { seeded } from '../../../src/tools/ear/clip';
import {
  answerInKey, askEarAgain, askedText, compareSound, EAR_QUESTIONS, earRight, earRound, firstWrong, isEarTrainingQuestion, keyName, keyText, mixUpText, parseNumber,
  questionSound, roundAnswers, semitonesOf, SONG_CONTEXTS, stepOf, stepSound, stepsOf, tonicMidi, voiceChord, type EarMode, type EarTrainingQuestion,
} from '../../../src/tools/earTraining/questions';

const MODES: EarMode[] = ['chords', 'notes'];
const EVERY = MODES.flatMap((mode) => stepsOf(mode).map((s, step) => ({ name: `${mode}: ${s.title}`, mode, step, s })));
const rounds = (mode: EarMode, step: number, n = 60) => Array.from({ length: n }, (_, i) => earRound(mode, step, seeded(i + 1)));
const question = (over: Partial<EarTrainingQuestion>): EarTrainingQuestion => ({ mode: 'chords', step: 1, n: 1, tonic: 3, answer: ['4'], midis: [], context: -1, ...over });

describe('a card\'s round', () => {
  it.each(EVERY)('asks eight questions of the step, each in a key of its own: $name', ({ mode, step, s }) => {
    for (const round of rounds(mode, step)) {
      expect(round).toHaveLength(EAR_QUESTIONS);
      expect(round.map((q) => q.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect(new Set(round.map((q) => q.tonic)).size).toBe(EAR_QUESTIONS);
      for (const q of round) {
        expect(q.answer).toHaveLength(s.length);
        expect(q.answer.every((a) => s.choices.includes(a))).toBe(true);
        expect(q.context).toBe(s.context === 'song' ? Math.min(SONG_CONTEXTS.length - 1, Math.max(0, q.context)) : -1);
        expect(isEarTrainingQuestion(JSON.parse(JSON.stringify(q)))).toBe(true);
      }
    }
  });

  it.each(EVERY)('spreads the answers evenly, with none that sounds like the one before it held on: $name', ({ mode, step, s }) => {
    for (const round of rounds(mode, step)) {
      const flat = round.flatMap((q) => q.answer);
      const counts = s.choices.map((label) => flat.filter((a) => a === label).length);
      // One more or less than its share, and one either side of that when the last of the bag was barred.
      expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(3);
      if (flat.length >= s.choices.length * 2) expect(Math.min(...counts)).toBeGreaterThan(0);
      for (const q of round) q.answer.forEach((a, i) => { if (i) expect(a).not.toBe(q.answer[i - 1]); });
      if (s.length === 1) flat.forEach((a, i) => { if (i > 1) expect(a === flat[i - 1] && a === flat[i - 2]).toBe(false); });
    }
  });

  it("can't be worked out from what came before", () => {
    // With three answers, one that goes round them in a fixed order always follows the same one: here each can follow either.
    const follows = new Map<string, Set<string>>();
    for (const round of rounds('chords', 0)) {
      const flat = round.flatMap((q) => q.answer);
      for (let i = 2; i < flat.length; i++) {
        const before = `${flat[i - 2]} ${flat[i - 1]}`;
        follows.set(before, (follows.get(before) ?? new Set()).add(flat[i]));
      }
    }
    for (const [before, after] of follows) expect(after.size, before).toBe(before[0] === before[2] ? 2 : 3);
  });

  it('puts each note on its step above the tonic, in some octave, and a run within an octave of itself', () => {
    for (const step of [2, 4, 6]) for (const q of rounds('notes', step, 20).flat()) {
      expect(q.midis).toHaveLength(q.answer.length);
      q.midis.forEach((midi, i) => {
        expect((midi - tonicMidi(q.tonic) - semitonesOf(q.answer[i]) + 120) % 12).toBe(0);
        if (i) expect(Math.abs(midi - q.midis[i - 1])).toBeLessThan(12);
      });
    }
  });

  it('gives nothing for a count the choices divide unevenly but the asked number', () => {
    expect(roundAnswers(stepsOf('chords')[1], 3, seeded(4)).flat()).toHaveLength(3);
  });
});

describe('a question asked again after a miss', () => {
  it('keeps its place in the round and changes its key, and can have another answer', () => {
    const [q] = earRound('chords', 2, seeded(8));
    const again = Array.from({ length: 60 }, (_, i) => askEarAgain(q, seeded(i + 1)));
    expect(again.every((a) => a.n === q.n && a.step === q.step && a.tonic !== q.tonic && isEarTrainingQuestion({ ...a }))).toBe(true);
    const same = again.filter((a) => a.answer[0] === q.answer[0]).length;
    expect(same).toBeGreaterThan(15);
    expect(same).toBeLessThan(55);
  });
});

describe('a kept question', () => {
  it('is dropped when the step no longer asks it', () => {
    const ok = question({});
    expect(isEarTrainingQuestion({ ...ok })).toBe(true);
    for (const over of [{ answer: ['2m'] }, { answer: ['4', '5'] }, { step: 7 }, { tonic: 12 }, { n: 0 }, { mode: 'rhythm' }, { context: 0 }, { midis: [60] }, { answer: '4' }]) {
      expect(isEarTrainingQuestion({ ...ok, ...over }), JSON.stringify(over)).toBe(false);
    }
  });
});

describe('numbers and keys', () => {
  it('reads a note and a chord number', () => {
    expect(parseNumber('6m')).toEqual({ root: 9, quality: 'minor' });
    expect(parseNumber('b7')).toEqual({ root: 10, quality: 'major' });
    expect(parseNumber('8')).toBeUndefined();
    expect(['1', 'b3', '6m', '7dim'].map(semitonesOf)).toEqual([0, 3, 9, 11]);
  });

  it('names a key as a person would', () => {
    expect([keyName(3, 'major'), keyName(6, 'minor')]).toEqual(['Eb', 'F# minor']);
  });

  it('only has steps whose every answer can be played', () => {
    for (const { s } of EVERY) for (const label of s.choices) expect(parseNumber(label), label).toBeDefined();
    for (const mode of MODES) expect(new Set(stepsOf(mode).map((s) => s.id)).size).toBe(stepsOf(mode).length);
  });
});

describe('what plays', () => {
  it('is the key, a breath, then the chord asked, the bass on its root', () => {
    const sound = questionSound(question({ answer: ['6m'] }));
    const starts = [...new Set(sound.tones.map((t) => Math.round(t.at * 100) / 100))];
    expect(starts).toEqual([0, 0.6, 1.2, 1.8, 2.85]);
    const asked = sound.tones.filter((t) => t.at > 2.5);
    expect(asked).toHaveLength(4);
    expect(new Set(asked.map((t) => t.midi % 12))).toEqual(new Set([0, 3, 7]));
    expect(Math.min(...asked.map((t) => t.midi)) % 12).toBe(0);
    expect(sound.duration).toBeGreaterThan(4);
  });

  it('sets the key with chords like a song\'s only where the step says', () => {
    for (const { mode, step, s } of EVERY) {
      const [q] = earRound(mode, step, seeded(3));
      const first = questionSound(q).tones.filter((t) => t.at === 0);
      const labels = q.context >= 0 ? SONG_CONTEXTS[q.context] : [s.scale === 'minor' ? '1m' : '1'];
      expect(Math.min(...first.map((t) => t.midi)) % 12).toBe((q.tonic + parseNumber(labels[0])!.root) % 12);
      expect(keyText(q)).toBe(s.context === 'song' ? 'Find 1 from the chords' : `In the key of ${keyName(q.tonic, s.scale)}`);
    }
  });

  it('voices chords close together above a lower bass', () => {
    const one = voiceChord(0, 'major', undefined);
    const four = voiceChord(5, 'major', one.notes);
    expect(one.bass).toBeLessThan(one.notes[0]);
    expect(Math.max(...four.notes.map((n, i) => Math.abs(n - one.notes[i])))).toBeLessThanOrEqual(3);
  });

  it('plays one step on its own, the high 1 an octave over the low one', () => {
    const q = question({ mode: 'notes', step: 0, answer: ['3'], midis: [67] });
    expect(stepSound(q, { label: '3', semitones: 4 }).tones[0].midi).toBe(67);
    expect(stepSound(q, { label: '1', semitones: 12 }).tones[0].midi - stepSound(q, { label: '1', semitones: 0 }).tones[0].midi).toBe(12);
    expect(new Set(stepSound(question({}), { label: '5', semitones: 7 }).tones.map((t) => t.midi % 12))).toEqual(new Set([10, 2, 5]));
  });

  it('compares what was picked with the right one, in that order', () => {
    const chords = compareSound(question({}), '6m', 0).tones;
    expect(chords.slice(0, 4).map((t) => t.midi % 12).sort()).toEqual([0, 0, 3, 7]);
    expect(chords.slice(4).map((t) => t.midi % 12).sort()).toEqual([0, 3, 8, 8].sort());
    const notes = compareSound(question({ mode: 'notes', step: 0, answer: ['3'], midis: [67] }), '5', 0).tones;
    expect(notes.map((t) => t.midi)).toEqual([70, 67]);
  });
});

describe('the answer', () => {
  it('is right only when every one of them is, and I don\'t know has none to compare', () => {
    const four = question({ step: 3, answer: ['1', '5', '6m', '4'] });
    expect(earRight(four, ['1', '5', '6m', '4'])).toBe(true);
    expect(earRight(four, ['1', '5', '4', '4'])).toBe(false);
    expect(firstWrong(four, ['1', '5', '4', '6m'])).toBe(2);
    expect(firstWrong(four, [])).toBe(-1);
    expect(earRight(four, [])).toBe(false);
  });

  it('is asked for and told in words', () => {
    expect(askedText(question({}))).toBe('Which chord is this?');
    expect(askedText(question({ step: 3, answer: ['1', '5', '6m', '4'] }))).toBe('Which chords are these?');
    expect(askedText(question({ mode: 'notes', answer: ['1'], midis: [60] }))).toBe('Which note is this?');
    expect(answerInKey(question({}))).toBe('4 in the key of Eb');
    expect(stepOf(question({})).title).toBe('Adds 6m');
  });

  it('explains a mix-up only between chords that share two notes', () => {
    expect(mixUpText('4', '6m')).toBe("4 and 6m share two notes, so they're easy to mix up. Listen to the bass: 4 has 4 at the bottom.");
    expect(mixUpText('4', '5')).toBeUndefined();
    expect(mixUpText('4', '4')).toBeUndefined();
  });
});
