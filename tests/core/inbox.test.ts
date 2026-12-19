import { describe, expect, it } from 'vitest';
import { inboxItems, markSkillsSeen, markTextsSeen, newPreparedTexts, newSkillCards, preparedLine, newSkillSearch, parseSeen, skillLanguageDeck } from '../../src/core/inbox';
import type { FsrsProposal } from '../../src/core/fsrsFit';
import type { Note } from '../../src/core/types';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h).getTime();
const skill = (id: number, deck = 'Polski::Skills', tags = ['skill']): Note => ({ id: String(id), deck, model: 'Basic', fields: {}, tags });

describe('parseSeen', () => {
  it('starts a fresh copy at now', () => {
    expect(parseSeen(null, 5)).toEqual({ baseline: 5, seen: {}, texts: [] });
  });
  it('keeps what was saved and drops what is not a number', () => {
    expect(parseSeen({ baseline: 3, seen: { Polski: 9, Bad: 'x' } }, 5)).toEqual({ baseline: 3, seen: { Polski: 9 }, texts: [] });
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
  const seen = { baseline: 100, seen: { Deutsch: 500 }, texts: [] };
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
    const items = inboxItems([proposal], [skill(150), skill(151)], { baseline: 100, seen: {}, texts: [] }, [], { ready: 0, failed: 0 });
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
  const seen = { baseline: 100, seen: {}, texts: [] };
  it('adds one row for finished notes and one for failed ones, only when there are some', () => {
    expect(inboxItems([], [], seen, [], { ready: 0, failed: 0 })).toEqual([]);
    expect(inboxItems([], [], seen, [], { ready: 4, failed: 0 })).toEqual([{ kind: 'notes', key: 'notes:ready', count: 4 }]);
    expect(inboxItems([], [], seen, [], { ready: 2, failed: 1 }).map((i) => i.key)).toEqual(['notes:ready', 'notes:failed']);
  });
});

describe('prepared episodes and videos', () => {
  const seen = { baseline: new Date(2026, 11, 10).getTime(), seen: {}, texts: [4] };
  const t = (id: number, kind: 'episode' | 'video', day: number) => ({ id, kind, at: new Date(2026, 11, day, 9).toISOString() });
  const all = [t(1, 'episode', 9), t(2, 'episode', 12), t(3, 'video', 13), t(4, 'episode', 14)];
  it('counts the ones prepared after the baseline that are not looked at', () => {
    expect(newPreparedTexts(all, seen).map((x) => x.id)).toEqual([2, 3]);
  });
  it('makes one row saying how many of each', () => {
    const [row] = inboxItems([], [], seen, all, { ready: 0, failed: 0 });
    expect(row).toEqual({ kind: 'prepared', key: 'texts:prepared', ids: [2, 3], episodes: 1, videos: 1 });
  });
  it('clears once they are marked as looked at', () => {
    expect(inboxItems([], [], markTextsSeen(seen, [2, 3]), all, { ready: 0, failed: 0 })).toEqual([]);
  });
  it('keeps only the latest ids', () => {
    expect(markTextsSeen({ ...seen, texts: [] }, Array.from({ length: 300 }, (_, i) => i)).texts).toHaveLength(200);
  });
  it('says the line', () => {
    expect(preparedLine(1, 0)).toBe('1 new episode ready');
    expect(preparedLine(3, 2)).toBe('3 new episodes and 2 new videos ready');
    expect(preparedLine(0, 1)).toBe('1 new video ready');
  });
});
