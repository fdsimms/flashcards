import { describe, expect, it } from 'vitest';
import { isHeardDrill, isSkillNote } from '../../../src/core/skillTag';
import type { Note } from '../../../src/core/types';
import { earCoverable, EAR_STEPS, earDraft, earLater, earReleasable, earSections, earStarted, earStarts, earStepOf, hasEarCards, earStepsIn, earToAdd, keySteps, type EarCardState } from '../../../src/tools/earTraining/cards';
import { stepsOf } from '../../../src/tools/earTraining/questions';
import { drillCapped, drillOfTags, skillFrontKey, type SkillCardInfo } from '../../../src/tools/skills';

const step = (id: string) => EAR_STEPS.find((s) => s.id === id)!;
const noteFor = (id: string): Pick<Note, 'tags'> => ({ tags: earDraft(step(id)).tags });
const state = (id: string, over: Partial<EarCardState> = {}): EarCardState => ({ id, step: step(id), suspended: false, settled: false, fresh: false, paused: false, ...over });
const waiting = { suspended: true, fresh: true };

describe('the notes', () => {
  it('have a side for Anki on a computer that names the step, no two alike, and no em dash', () => {
    const drafts = EAR_STEPS.map(earDraft);
    expect(new Set(drafts.map((d) => skillFrontKey(d.fields.Front))).size).toBe(EAR_STEPS.length);
    expect(drafts[1].fields.Front).toBe('<div><b>Chords by ear: Adds 6m</b></div><div>Have someone play a key, then one of these chords: 1, 4, 5, 6m. Say which you heard.</div>');
    expect(earDraft(step('ear-chords-find-key')).fields.Front).toContain("Have someone play chords like a song's, then four of these chords in a row: 1, 2m, 3m, 4, 5, 6m. Say which you heard.");
    expect(JSON.stringify(drafts)).not.toContain('\u2014');
  });

  it('are skill cards of their own step, only heard, kept to a week, and in no language', () => {
    for (const s of EAR_STEPS) {
      const { tags } = earDraft(s);
      expect(earStepOf(tags)).toBe(s);
      expect(drillOfTags(tags)).toBeUndefined();
      expect([isSkillNote({ tags }), isHeardDrill({ tags }), drillCapped(tags)]).toEqual([true, true, true]);
    }
    expect(earStepOf(['skill', 'skill::drill::time-hours', 'skill::lang::th'])).toBeUndefined();
    expect(earStepOf(['skill::drill::ear-chords-main'])).toBeUndefined();
  });

  it('keep the steps already in cards, each asking what it did when it was added', () => {
    const six = ['1', '2m', '3m', '4', '5', '6m'];
    const seven = ['1', '2', '3', '4', '5', '6', '7'];
    const first: Record<string, [choices: string[], length?: number]> = {
      'ear-chords-main': [['1', '4', '5']], 'ear-chords-six-minor': [['1', '4', '5', '6m']], 'ear-chords-key': [six], 'ear-chords-four': [six, 4],
      'ear-chords-outside': [[...six, 'b3', '4m', 'b6', 'b7']], 'ear-chords-minor': [['1m', 'b3', '4m', '5m', '5', 'b6', 'b7']], 'ear-chords-find-key': [six, 4],
      'ear-notes-triad': [['1', '3', '5']], 'ear-notes-one-to-five': [['1', '2', '3', '4', '5']], 'ear-notes-scale': [seven], 'ear-notes-two': [seven, 2],
      'ear-notes-three': [seven, 3], 'ear-notes-minor': [['1', '2', 'b3', '4', '5', 'b6', 'b7']], 'ear-notes-outside': [[...seven, 'b2', 'b3', 'b5', 'b6', 'b7']], 'ear-notes-find-1': [seven],
    };
    for (const [id, [choices, length = 1]] of Object.entries(first)) {
      const s = stepsOf(step(id).mode)[step(id).step];
      expect([[...s.choices].sort(), s.length], id).toEqual([[...choices].sort(), length]);
    }
  });
});

describe('adding them', () => {
  it('starts where it was asked to, with every group after the first, and leaves out what is there', () => {
    const added = earToAdd({ chords: 1, notes: 0 }, []).map((s) => s.id);
    expect(added).toHaveLength(EAR_STEPS.length - 1);
    expect(added).not.toContain('ear-chords-main');
    expect([keySteps('chords'), keySteps('notes')]).toEqual([4, 5]);
    expect(earToAdd({ chords: 4 }, []).map((s) => s.id).slice(0, 2)).toEqual(['ear-chords-two', 'ear-chords-four']);
    expect(earToAdd({ chords: 4 }, earToAdd({ chords: 4 }, []).slice(1).map((s) => noteFor(s.id))).map((s) => s.id)).toEqual(['ear-chords-two']);
    expect(earToAdd({}, [])).toEqual([]);
  });

  it('has only the steps that build on nothing else there start now', () => {
    const now = (starts: Parameters<typeof earToAdd>[0]) => {
      const ids = earStepsIn(earToAdd(starts, []).map((s) => noteFor(s.id)));
      const later = earLater(ids);
      return [...ids].filter((id) => !later.has(id));
    };
    expect(now({ chords: 1, notes: 0 })).toEqual(['ear-chords-six-minor', 'ear-notes-triad']);
    // Past the first group, every group that only builds on it.
    expect(now({ chords: keySteps('chords') })).toEqual(['ear-chords-two', 'ear-chords-outside-b7', 'ear-chords-1-over-3', 'ear-chords-5-7', 'ear-chords-5sus4', 'ear-chords-minor-main']);
  });

  it('has both ladders on from their first step until one is added, then only what is asked for', () => {
    expect(earStarts({ on: {}, at: {} }, {})).toEqual({ chords: 0, notes: 0 });
    expect(earStarts({ on: { notes: false }, at: { chords: 1, notes: 3 } }, {})).toEqual({ chords: 1 });
    expect(earStarts({ on: {}, at: {} }, { chords: 1 })).toEqual({ chords: 1 });
    expect(earStarts({ on: { notes: true }, at: {} }, { chords: 1 })).toEqual({ chords: 1, notes: 0 });
  });

  it('starts an added ladder earlier when asked, and never later', () => {
    const notes = earToAdd({ chords: 3 }, []).map((s) => noteFor(s.id));
    const started = earStarted(notes);
    expect(started).toEqual({ chords: 3 });
    const earlier = earStarts({ on: {}, at: { chords: 1 } }, started);
    expect(earToAdd(earlier, notes).map((s) => s.id)).toEqual(['ear-chords-six-minor', 'ear-chords-adds-2m']);
    expect(earStarts({ on: {}, at: { chords: 4 } }, started)).toEqual({ chords: 3 });
    expect(earStarted([noteFor('ear-chords-minor')])).toEqual({ chords: keySteps('chords') });
  });

  it('finds the steps missing from cards added when there were fewer, each waiting in its place', () => {
    const old = ['six-minor', 'key', 'four', 'outside', 'minor', 'find-key'].map((id) => noteFor(`ear-chords-${id}`));
    const missing = earToAdd(earStarts({ on: {}, at: {} }, earStarted(old)), old).map((s) => s.id);
    expect(missing.slice(0, 3)).toEqual(['ear-chords-adds-2m', 'ear-chords-two', 'ear-chords-outside-b7']);
    expect(missing).toHaveLength(stepsOf('chords').length - 1 - old.length);
    const later = earLater(new Set([...earStepsIn(old), ...missing]));
    expect(missing.every((id) => later.has(id))).toBe(true);
  });

  it('are found by the deck they are in', () => {
    const notes = [{ ...noteFor('ear-notes-triad'), deck: 'Music::Ears' }, { tags: ['skill'], deck: 'Thai' }];
    expect([hasEarCards('Music::Ears', notes), hasEarCards('Music', notes), hasEarCards('Thai', notes)]).toEqual([true, false, false]);
  });
});

describe('the ladder', () => {
  it('releases a step once the one before it is due a week out, and not sooner', () => {
    const cards = (settled: boolean) => [state('ear-chords-six-minor', { settled }), state('ear-chords-adds-2m', waiting), state('ear-chords-key', waiting), state('ear-notes-triad'), state('ear-notes-adds-2', waiting)];
    expect(earReleasable(cards(false))).toEqual([]);
    expect(earReleasable(cards(true))).toEqual(['ear-chords-adds-2m']);
  });

  it('starts the groups that build on the same one together, and each goes on by itself', () => {
    const all = (settled: string[]) => EAR_STEPS.filter((s) => s.mode === 'chords').map((s) => state(s.id, settled.includes(s.id) ? { settled: true } : waiting));
    const key = ['main', 'six-minor', 'adds-2m', 'key'].map((id) => `ear-chords-${id}`);
    expect(earReleasable(all(key))).toEqual(['ear-chords-two', 'ear-chords-outside-b7', 'ear-chords-1-over-3', 'ear-chords-5-7', 'ear-chords-5sus4', 'ear-chords-minor-main']);
    expect(earReleasable(all([...key, 'ear-chords-1-over-3']))).toContain('ear-chords-7dim');
    expect(earReleasable(all([...key, 'ear-chords-1-over-3']))).not.toContain('ear-chords-4maj7');
    expect(earReleasable(all([...key, 'ear-chords-two', 'ear-chords-four']))).toContain('ear-chords-find-key');
  });

  it('goes on past a step set aside, and one with no card', () => {
    expect(earReleasable([state('ear-chords-six-minor', { suspended: true, setAside: 'stopped' }), state('ear-chords-key', waiting)])).toEqual(['ear-chords-key']);
    expect(earReleasable([state('ear-chords-main', { settled: true }), state('ear-chords-four', waiting)])).toEqual(['ear-chords-four']);
  });

  it('leaves alone what the learner suspended, a paused deck, and a step waiting for nothing', () => {
    const before = state('ear-chords-six-minor', { settled: true });
    expect(earReleasable([before, state('ear-chords-key', { suspended: true, fresh: false })])).toEqual([]);
    expect(earReleasable([before, state('ear-chords-key', { ...waiting, paused: true })])).toEqual([]);
    expect(earReleasable([state('ear-chords-key', waiting)])).toEqual([]);
  });

  it('sets aside a step once a later one that asks all of it is known, so each ladder comes down to the few that differ', () => {
    const settledFrom = (mode: string, upTo: number) => EAR_STEPS.filter((s) => s.mode === mode && s.step <= upTo).map((s) => state(s.id, { settled: true }));
    expect(earCoverable(settledFrom('chords', 0))).toEqual([]);
    expect(earCoverable([state('ear-chords-main'), state('ear-chords-six-minor')])).toEqual([]);
    expect(earCoverable(settledFrom('chords', 1))).toEqual(['ear-chords-main']);
    const left = (mode: string) => { const all = settledFrom(mode, EAR_STEPS.length); const gone = new Set(earCoverable(all)); return all.map((s) => s.id).filter((id) => !gone.has(id)); };
    expect(left('chords')).toEqual(['ear-chords-outside', 'ear-chords-1-over-5', 'ear-chords-6m7', 'ear-chords-1sus2', 'ear-chords-minor', 'ear-chords-find-key']);
    expect(left('notes')).toEqual(['ear-notes-three', 'ear-notes-minor', 'ear-notes-outside', 'ear-notes-find-1']);
  });
});

describe('what the screen lists', () => {
  const info = (id: string, over: Partial<SkillCardInfo> = {}): SkillCardInfo => ({ tags: noteFor(id).tags, suspended: false, started: true, settled: false, dueInDays: 3, percent: 92, noteId: id, ...over });
  const locked = { suspended: true, started: false, percent: undefined };

  const inGroup = (cards: SkillCardInfo[], group: string) => earSections(cards)[0].groups.find((g) => g.group === group)!;

  it('is every group of a mode that has been added, on the step it has reached', () => {
    const cards = [
      info('ear-chords-six-minor', { settled: true }), info('ear-chords-adds-2m', { dueInDays: 1 }), info('ear-chords-key', locked),
      info('ear-chords-two', locked), info('ear-chords-four', locked), info('ear-chords-outside-b7', { started: false }),
    ];
    const [chords, ...rest] = earSections(cards);
    expect(rest).toEqual([]);
    expect(chords.title).toBe('Chords');
    expect(chords.groups.map((g) => [g.title, g.known, g.rows.length])).toEqual([
      ['In the key', 2, 4], ['In a row', 0, 2], ['Outside the key', 0, 4], ['Inversions', 0, 5], ['7ths', 0, 5], ['Sus chords', 0, 3], ['Minor keys', 0, 5], ['No key given', 0, 1],
    ]);
    expect(chords.groups.slice(0, 4).map((g) => g.detail)).toEqual(['Adds 2m\nDue tomorrow', 'Starts once you know “Adds 3m” well', 'Adds b7\nNot started yet', 'Not added yet']);
  });

  it('has a row for each step of a group, with what each one waits for', () => {
    const cards = [info('ear-chords-six-minor'), info('ear-chords-adds-2m', locked), info('ear-chords-outside-b7', locked), info('ear-chords-outside-4m', locked)];
    expect(inGroup(cards, 'key').rows).toMatchObject([
      { title: '1, 4 and 5', detail: 'You started after this step', locked: false, covered: true },
      { title: 'Adds 6m', detail: 'Next in 3 days', meter: 92, locked: false },
      { title: 'Adds 2m', detail: 'Starts once you know “Adds 6m” well', locked: true },
      { title: 'Adds 3m', detail: 'Not added yet', locked: false },
    ]);
    expect(earSections([info('ear-chords-two')])[0].groups[0]).toMatchObject({ known: 4, detail: 'You started after these steps' });
    // Under its own heading a step is named without it, and in full beside another group's.
    expect(inGroup(cards, 'outside').rows.slice(0, 2).map((r) => r.detail)).toEqual(['Starts once you know “Adds 2m” well', 'Starts once you know “Adds b7” well']);
    expect(inGroup([info('ear-chords-four'), info('ear-chords-find-key', locked)], 'find').detail).toBe('Starts once you know “Four chords in a row” well');
  });

  it('says which step covers one, and offers to stop one that has gone well for weeks', () => {
    const aside = (id: string, tag: string) => info(id, { tags: [...noteFor(id).tags, tag], suspended: true });
    const key = inGroup([aside('ear-notes-triad', 'skill::covered'), aside('ear-notes-adds-2', 'skill::stopped'), info('ear-notes-one-to-five', { settled: true, weeks: 6 }), info('ear-notes-adds-6', { started: false })], 'key');
    expect(key.rows.slice(0, 4)).toMatchObject([
      { title: '1, 3 and 5', detail: 'Covered by “Adds 4”', locked: false, covered: true },
      { title: 'Adds 2', detail: 'Stopped', locked: false, action: { kind: 'start', noteId: 'ear-notes-adds-2' } },
      { title: 'Adds 4', detail: 'Right 6 weeks in a row', locked: false, clean: true, action: { kind: 'stop', noteId: 'ear-notes-one-to-five' } },
      { title: 'Adds 6', detail: 'Not started yet', locked: false },
    ]);
    // One stopped is no longer asked, but nothing says it's known.
    expect(key.known).toBe(2);
  });
});
