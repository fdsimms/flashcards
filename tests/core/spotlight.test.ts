import { describe, expect, it } from 'vitest';
import { addRecent, parseRecents, parseSpotQuery, spotResults, wordActions, type SpotItem } from '../../src/core/spotlight';

const item = (id: string, title: string, group: SpotItem['group'], more: Partial<SpotItem> = {}): SpotItem => ({
  id, title, group, icon: 'x', tint: 'app', go: { type: 'sync' }, ...more,
});
const study = { kind: 'study' as const, label: 'Study', go: { type: 'sync' as const } };
const play = { kind: 'play' as const, label: 'Play', go: { type: 'sync' as const } };

const ITEMS = [
  item('setting', 'Thai tone colors', 'app'),
  item('deck', 'Thai', 'deck', { quick: study }),
  item('show', 'Learn Thai Podcast', 'listen', { quick: play }),
  item('e1', 'Ordering food', 'listen', { detail: 'Learn Thai Podcast', quick: play }),
];

describe('parseSpotQuery', () => {
  it('splits off what to do', () => {
    expect(parseSpotQuery('  study   Thai ')).toEqual({ verb: 'study', text: 'Thai' });
    expect(parseSpotQuery('look up กิน')).toEqual({ verb: 'lookUp', text: 'กิน' });
    expect(parseSpotQuery('play')).toEqual({ text: 'play' });
  });
});

describe('spotResults', () => {
  it('puts the closest name first and groups the rest, a tie in the order of the sections', () => {
    const r = spotResults(ITEMS, [], 'thai', false);
    expect(r.top?.id).toBe('deck');
    expect(r.sections.map((s) => s.group)).toEqual(['listen', 'app']);
    expect(r.more).toBe(false);
  });

  it('has no top hit for a match outside the name', () => {
    const r = spotResults([ITEMS[3]], [], 'podcast', false);
    expect(r.top).toBeUndefined();
    expect(r.sections[0].items.map((i) => i.id)).toEqual(['e1']);
  });

  it('lists a thing once, keeping the first', () => {
    const r = spotResults([ITEMS[3], { ...ITEMS[3], title: 'Ordering food again' }], [], 'ordering', false);
    expect(r.top?.title).toBe('Ordering food');
    expect(r.sections).toEqual([]);
  });

  it('keeps what a verb can act on', () => {
    expect(spotResults(ITEMS, [], 'study thai', false).top?.id).toBe('deck');
    expect(spotResults(ITEMS, [], 'study thai', false).sections).toEqual([]);
    expect(spotResults(ITEMS, [], 'play thai', false).top?.id).toBe('show');
  });

  it('puts notes last, and only notes for add and look up', () => {
    const note = item('n', 'ไทย', 'note');
    expect(spotResults(ITEMS, [note], 'thai', false).sections.at(-1)?.group).toBe('note');
    expect(spotResults(ITEMS, [note], 'play thai', false).sections.some((s) => s.group === 'note')).toBe(false);
    expect(spotResults(ITEMS, [note], 'add thai', false).sections.map((s) => s.group)).toEqual(['note']);
  });

  it('cuts a section until See all results', () => {
    const many = [1, 2, 3, 4, 5].map((n) => item(`e${n}`, `Thai ${n}`, 'listen'));
    const short = spotResults(many, [], 'thai', false);
    expect(short.sections[0].items).toHaveLength(3);
    expect(short.more).toBe(true);
    const all = spotResults(many, [], 'thai', true);
    expect(all.sections[0].items).toHaveLength(4);
    expect(all.more).toBe(false);
  });
});

describe('wordActions', () => {
  it('offers to add and look up what was typed', () => {
    expect(wordActions('กิน', true).map((a) => a.id)).toEqual(['action:add', 'action:lookup']);
    expect(wordActions('look up กิน', true).map((a) => a.id)).toEqual(['action:lookup', 'action:add']);
    expect(wordActions('กิน', false).map((a) => a.id)).toEqual(['action:add']);
    expect(wordActions('study thai', true)).toEqual([]);
    expect(wordActions('  ', true)).toEqual([]);
  });
});

describe('recent searches', () => {
  it('keeps the latest first, once, six at most', () => {
    expect(addRecent(['thai', 'kot'], ' Thai ')).toEqual(['Thai', 'kot']);
    expect(addRecent(['1', '2', '3', '4', '5', '6'], '7')).toEqual(['7', '1', '2', '3', '4', '5']);
    expect(addRecent(['a'], '  ')).toEqual(['a']);
  });

  it('reads anything else as none', () => {
    expect(parseRecents({})).toEqual([]);
    expect(parseRecents(['a', 2, '', 'b'])).toEqual(['a', 'b']);
  });
});
