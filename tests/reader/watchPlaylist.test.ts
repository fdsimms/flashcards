import { describe, expect, it } from 'vitest';
import { positionLine, queuePosition, sharedChannel, watchQueue, type ShelfEntry, type WatchList } from '../../src/reader/watchPlaylist';

const video = (id: string) => ({ id, title: `Video ${id}`, channel: 'Comprehensible Thai', seconds: 600 });
const list: WatchList = { id: 'PL1', title: 'Thai ALG Course', channel: 'Comprehensible Thai', videos: ['a', 'b', 'c', 'd', 'e'].map(video) };
const shelf: Record<string, ShelfEntry> = {
  a: { textId: 1, preparing: false, watched: true },
  b: { textId: 2, preparing: true, watched: false },
  c: { textId: 3, preparing: false, watched: false },
  e: { textId: 5, preparing: false, watched: false },
};
const queue = (archived: string[] = [], current: string | null = null) => watchQueue(list, (id) => shelf[id], new Set(archived), current);

describe('watch playlist', () => {
  it('queues the videos on the shelf and finished preparing, in the list order', () => {
    expect(queue().map((v) => [v.id, v.textId, v.watched])).toEqual([['a', 1, true], ['c', 3, false], ['e', 5, false]]);
  });

  it('leaves out an archived video, except the one playing', () => {
    expect(queue(['c']).map((v) => v.id)).toEqual(['a', 'e']);
    expect(queue(['c'], 'c').map((v) => v.id)).toEqual(['a', 'c', 'e']);
  });

  it('says where the video playing is, with its neighbors', () => {
    const q = queue();
    expect(queuePosition(q, 'c')).toMatchObject({ index: 1, total: 3, previous: { id: 'a' }, next: { id: 'e' } });
    expect(queuePosition(q, 'a')?.previous).toBeNull();
    expect(queuePosition(q, 'e')?.next).toBeNull();
    expect(queuePosition(q, 'd')).toBeNull();
    expect(queuePosition(q, null)).toBeNull();
  });

  it('names the channel only when every video shares it', () => {
    expect(sharedChannel(list.videos)).toBe('Comprehensible Thai');
    expect(sharedChannel([...list.videos, { ...video('z'), channel: 'Other' }])).toBe('');
    expect(sharedChannel([])).toBe('');
  });

  it('counts the prepared ones, not the whole playlist', () => {
    expect(positionLine({ index: 2, total: 12 })).toBe('3 of 12 prepared');
  });
});
