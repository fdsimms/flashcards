import { describe, expect, it } from 'vitest';
import { isHeardDrill, isSkillNote } from '../../../src/core/skillTag';
import type { Note } from '../../../src/core/types';
import { earCoverable, EAR_STEPS, earDraft, earLater, earReleasable, earSections, earStarted, earStarts, earStepOf, hasEarCards, earStepsIn, earToAdd, type EarCardState } from '../../../src/tools/earTraining/cards';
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

  it('keep the step ids already in cards', () => {
    // An id is in the tag of a card already added: change one and that card is no longer a drill.
    expect(EAR_STEPS.map((s) => s.id)).toEqual([
      'ear-chords-main', 'ear-chords-six-minor', 'ear-chords-key', 'ear-chords-four', 'ear-chords-outside', 'ear-chords-minor', 'ear-chords-find-key',
      'ear-notes-triad', 'ear-notes-one-to-five', 'ear-notes-scale', 'ear-notes-two', 'ear-notes-three', 'ear-notes-minor', 'ear-notes-outside', 'ear-notes-find-1',
    ]);
  });
});

describe('adding them', () => {
  it('starts each ladder where it was asked to, and leaves out what is there', () => {
    expect(earToAdd({ chords: 1, notes: 0 }, [])).toHaveLength(14);
    expect(earToAdd({ chords: 5 }, []).map((s) => s.id)).toEqual(['ear-chords-minor', 'ear-chords-find-key']);
    expect(earToAdd({ chords: 5 }, [noteFor('ear-chords-minor')]).map((s) => s.id)).toEqual(['ear-chords-find-key']);
    expect(earToAdd({}, [])).toEqual([]);
  });

  it('has only the first step of each ladder start now', () => {
    const ids = earStepsIn(earToAdd({ chords: 1, notes: 0 }, []).map((s) => noteFor(s.id)));
    const later = earLater(ids);
    expect([...ids].filter((id) => !later.has(id))).toEqual(['ear-chords-six-minor', 'ear-notes-triad']);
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
    expect(earToAdd(earlier, notes).map((s) => s.id)).toEqual(['ear-chords-six-minor', 'ear-chords-key']);
    expect(earStarts({ on: {}, at: { chords: 5 } }, started)).toEqual({ chords: 3 });
  });

  it('are found by the deck they are in', () => {
    const notes = [{ ...noteFor('ear-notes-triad'), deck: 'Music::Ears' }, { tags: ['skill'], deck: 'Thai' }];
    expect([hasEarCards('Music::Ears', notes), hasEarCards('Music', notes), hasEarCards('Thai', notes)]).toEqual([true, false, false]);
  });
});

describe('the ladder', () => {
  it('releases a step once the one before it is due a week out, and not sooner', () => {
    const cards = (settled: boolean) => [state('ear-chords-six-minor', { settled }), state('ear-chords-key', waiting), state('ear-chords-four', waiting), state('ear-notes-triad'), state('ear-notes-one-to-five', waiting)];
    expect(earReleasable(cards(false))).toEqual([]);
    expect(earReleasable(cards(true))).toEqual(['ear-chords-key']);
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
    const left = (mode: string) => { const all = settledFrom(mode, 9); const gone = new Set(earCoverable(all)); return all.map((s) => s.id).filter((id) => !gone.has(id)); };
    expect(left('chords')).toEqual(['ear-chords-outside', 'ear-chords-minor', 'ear-chords-find-key']);
    expect(left('notes')).toEqual(['ear-notes-three', 'ear-notes-minor', 'ear-notes-outside', 'ear-notes-find-1']);
  });
});

describe('what the screen lists', () => {
  const info = (id: string, over: Partial<SkillCardInfo> = {}): SkillCardInfo => ({ tags: noteFor(id).tags, suspended: false, started: true, settled: false, dueInDays: 3, percent: 92, noteId: id, ...over });
  const locked = { suspended: true, started: false, percent: undefined };

  it('is every step of a ladder that has been added, with what each one waits for', () => {
    const [chords, ...rest] = earSections([info('ear-chords-six-minor'), info('ear-chords-key', locked), info('ear-chords-four', locked)]);
    expect(rest).toEqual([]);
    expect(chords.title).toBe('Chords');
    expect(chords.rows.slice(0, 5)).toEqual([
      { title: '1, 4 and 5', detail: 'You started after this step', locked: false, covered: true },
      { title: 'Adds 6m', detail: 'Next in 3 days', meter: 92, locked: false },
      { title: 'All six chords in the key', detail: 'Starts once you know “Adds 6m” well', locked: true },
      { title: 'Four chords in a row', detail: 'Starts once you know “All six chords in the key” well', locked: true },
      { title: 'Chords outside the key', detail: 'Not added yet', locked: false },
    ]);
  });

  it('says which step covers one, and offers to stop one that has gone well for weeks', () => {
    const aside = (id: string, tag: string) => info(id, { tags: [...noteFor(id).tags, tag], suspended: true });
    const rows = earSections([aside('ear-notes-triad', 'skill::covered'), aside('ear-notes-one-to-five', 'skill::stopped'), info('ear-notes-scale', { settled: true, weeks: 6 }), info('ear-notes-two', { started: false })])[0].rows;
    expect(rows.slice(0, 4)).toEqual([
      { title: '1, 3 and 5', detail: 'Covered by “All seven notes”', locked: false, covered: true },
      { title: '1 to 5', detail: 'Stopped', locked: false, action: { kind: 'start', noteId: 'ear-notes-one-to-five' } },
      { title: 'All seven notes', detail: 'Right 6 weeks in a row', locked: false, clean: true, action: { kind: 'stop', noteId: 'ear-notes-scale' } },
      { title: 'Two notes in a row', detail: 'Not started yet', locked: false },
    ]);
  });
});
