import { describe, expect, it } from 'vitest';
import { videoOrder } from '../../src/reader/episodeView';
import { firstToPlay, isReadable, positionLine, queuePosition, sharedChannel, shuffledIds, videoStatus, watchQueue, watchTarget, type ShelfEntry, type WatchList } from '../../src/reader/watchPlaylist';

const video = (id: string) => ({ id, title: `Video ${id}`, channel: 'Comprehensible Thai', seconds: 600 });
const list: WatchList = { id: 'PL1', title: 'Thai ALG Course', channel: 'Comprehensible Thai', videos: ['a', 'b', 'c', 'd', 'e'].map(video), order: null };
const shelf: Record<string, ShelfEntry> = {
  a: { textId: 1, preparing: false, watched: true },
  b: { textId: 2, preparing: true, watched: false },
  c: { textId: 3, preparing: false, watched: false },
  e: { textId: 5, preparing: false, watched: false },
};
const queue = (archived: string[] = [], current: string | null = null, marked: string[] = [], from: WatchList = list) =>
  watchQueue(from, (id) => shelf[id], new Set(archived), new Set(marked), current);

describe('watch playlist', () => {
  it('queues every video of the list, prepared or not, in the list order', () => {
    expect(queue().map((v) => [v.id, v.textId, v.preparing, v.watched])).toEqual([
      ['a', 1, false, true],
      ['b', 2, true, false],
      ['c', 3, false, false],
      ['d', null, false, false],
      ['e', 5, false, false],
    ]);
  });

  it('goes through the list in the sort its page has', () => {
    const order = videoOrder(list.videos, 'reversed');
    expect(order).toEqual(['e', 'd', 'c', 'b', 'a']);
    const sorted = queue([], null, [], { ...list, order });
    expect(sorted.map((v) => v.id)).toEqual(order);
    expect(firstToPlay(sorted)?.id).toBe('e');
  });

  it('reads a video marked on the phone as watched', () => {
    expect(queue([], null, ['d']).find((v) => v.id === 'd')?.watched).toBe(true);
  });

  it('leaves out an archived video, except the one playing', () => {
    expect(queue(['c']).map((v) => v.id)).toEqual(['a', 'b', 'd', 'e']);
    expect(queue(['c'], 'c').map((v) => v.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('plays in the shuffled order once there is one, with any video it lacks after', () => {
    expect(queue([], null, [], { ...list, order: ['e', 'c', 'a', 'd'] }).map((v) => v.id)).toEqual(['e', 'c', 'a', 'd', 'b']);
  });

  it('says where the video playing is, with its neighbors', () => {
    const q = queue();
    expect(queuePosition(q, 'c')).toMatchObject({ index: 2, total: 5, previous: { id: 'b' }, next: { id: 'd' } });
    expect(queuePosition(q, 'a')?.previous).toBeNull();
    expect(queuePosition(q, 'e')?.next).toBeNull();
    expect(queuePosition(q, 'z')).toBeNull();
    expect(queuePosition(q, null)).toBeNull();
  });

  it('names the channel only when every video shares it', () => {
    expect(sharedChannel(list.videos)).toBe('Comprehensible Thai');
    expect(sharedChannel([...list.videos, { ...video('z'), channel: 'Other' }])).toBe('');
    expect(sharedChannel([])).toBe('');
  });

  it('counts the whole list', () => {
    expect(positionLine({ index: 1, total: 206 })).toBe('2 of 206');
  });

  it('opens a prepared video with its text, and any other as the video alone', () => {
    const q = queue();
    expect(watchTarget(q[0])).toEqual({ text: '1' });
    expect(watchTarget(q[1])).toEqual({ video: 'b' });
    expect(watchTarget(q[3])).toEqual({ video: 'd' });
    expect(q.map(isReadable)).toEqual([true, false, true, false, true]);
  });

  it('says where each video stands under its title', () => {
    expect(queue().map(videoStatus)).toEqual(['Watched', 'Being prepared', 'Ready to read along', null, 'Ready to read along']);
  });

  it('starts Play at the first video not watched, or the first when all are', () => {
    expect(firstToPlay(queue())?.id).toBe('b');
    expect(firstToPlay(queue([], null, ['b', 'c', 'd', 'e']))?.id).toBe('a');
    expect(firstToPlay([])).toBeNull();
  });

  it('shuffles every id once', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const out = shuffledIds(ids, () => 0);
    expect([...out].sort()).toEqual(ids);
    expect(out).not.toEqual(ids);
    expect(shuffledIds(ids, () => 0.999)).toEqual(ids);
  });
});
