import { describe, expect, it } from 'vitest';
import { inboxItems, markSkillsSeen, newSkillCards, newSkillSearch, parseSeen, skillLanguageDeck } from '../../src/core/inbox';
import type { FsrsProposal } from '../../src/core/fsrsFit';
import type { Note } from '../../src/core/types';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();
const skill = (id: number, deck = 'Polski::Skills', tags = ['skill']): Note => ({ id: String(id), deck, model: 'Basic', fields: {}, tags });

describe('parseSeen', () => {
  it('starts a fresh copy at now', () => {
    expect(parseSeen(null, 5)).toEqual({ baseline: 5, seen: {} });
  });
  it('keeps what was saved and drops what is not a number', () => {
    expect(parseSeen({ baseline: 3, seen: { Polski: 9, Bad: 'x' } }, 5)).toEqual({ baseline: 3, seen: { Polski: 9 } });
  });
});

describe('skillLanguageDeck', () => {
  it('is the deck above the Skills subdeck', () => {
    expect(skillLanguageDeck(skill(1))).toBe('Polski');
    expect(skillLanguageDeck(skill(1, 'Languages::Polski::Skills'))).toBe('Languages::Polski');
  });
  it('is nothing for a note that is not a skill card or not in a Skills deck', () => {
    expect(skillLanguageDeck(skill(1, 'Polski::Skills', ['skill::words']))).toBeUndefined();
    expect(skillLanguageDeck(skill(1, 'Polski'))).toBeUndefined();
    expect(skillLanguageDeck(skill(1, 'Skills'))).toBeUndefined();
  });
});

describe('newSkillCards', () => {
  const seen = { baseline: 100, seen: { Deutsch: 500 } };
  it('counts cards added after the baseline, per language deck', () => {
    const notes = [skill(50), skill(150), skill(200), skill(400, 'Deutsch::Skills'), skill(600, 'Deutsch::Skills')];
    expect(newSkillCards(notes, seen)).toEqual([
      { deck: 'Polski', count: 2, since: 100 },
      { deck: 'Deutsch', count: 1, since: 500 },
    ]);
  });
  it('is empty once every deck has been looked at', () => {
    expect(newSkillCards([skill(150)], markSkillsSeen(seen, 'Polski', 300))).toEqual([]);
  });
});

describe('inboxItems', () => {
  it('lists new weights before skill cards, one row each', () => {
    const proposal = { preset_id: 7 } as FsrsProposal;
    const items = inboxItems([proposal], [skill(150), skill(151)], { baseline: 100, seen: {} }, { ready: 0, failed: 0 });
    expect(items.map((i) => i.key)).toEqual(['fsrs:7', 'skills:Polski']);
    expect(items[1]).toMatchObject({ kind: 'skills', count: 2 });
  });
});

describe('newSkillSearch', () => {
  it('asks for today alone when the learner last looked today', () => {
    expect(newSkillSearch(at(2026, 11, 12, 9), new Date(2026, 11, 12, 15), 4)).toBe('tag:skill added:1');
  });
  it('reaches back far enough to include the day of the last look', () => {
    const q = newSkillSearch(at(2026, 11, 9, 9), new Date(2026, 11, 12, 15), 4);
    expect(Number(/added:(\d+)/.exec(q)?.[1])).toBeGreaterThanOrEqual(4);
  });
});

describe('inboxItems and the note queue', () => {
  const seen = { baseline: 100, seen: {} };
  it('adds one row for finished notes and one for failed ones, only when there are some', () => {
    expect(inboxItems([], [], seen, { ready: 0, failed: 0 })).toEqual([]);
    expect(inboxItems([], [], seen, { ready: 4, failed: 0 })).toEqual([{ kind: 'notes', key: 'notes:ready', count: 4 }]);
    expect(inboxItems([], [], seen, { ready: 2, failed: 1 }).map((i) => i.key)).toEqual(['notes:ready', 'notes:failed']);
  });
});
