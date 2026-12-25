import { describe, expect, it } from 'vitest';
import type { GrammarList, Shelf, ShelfText } from '../../src/reader/api';
import { cardDetail, episodeLabel, grammarStepNote, hasPracticeRoom, isWatched, makingByTab, minutesFor, ownByTab, nextInOrder, playMinutes, playOrder, readAlongKeys, reasonLabel, upNextOrder, stepGrammarUses, stepLength, surprisePick, textMinutes, upNextSummary, watchedCover } from '../../src/reader/shelf';

const text = (over: Partial<ShelfText> = {}): ShelfText => ({
  id: 1, title: 'At the stall', topic: 'Food stall', topic_id: 1, form: 'dialogue', lines: 8,
  stretch: [], reason: 'new', coverage: 0.95, episode: 0, ...over,
});

describe('the shelf', () => {
  it('says how long a text takes, never under a minute', () => {
    expect(minutesFor(6)).toBe(2);
    expect(minutesFor(12)).toBe(4);
    expect(minutesFor(1)).toBe(1);
    expect(cardDetail(text({ form: 'story', lines: 12 }))).toEqual({ form: 'Story', length: '4 min' });
  });

  it("takes a video's or an episode's length from how long it plays, not its lines", () => {
    const video = { id: 'vid', channel: 'Thai Street', generated: true };
    expect(textMinutes(text({ lines: 350, video: { ...video, seconds: 1210 } }))).toBe(20);
    expect(textMinutes(text({ lines: 90, podcast: { show: 'RIAM THAI', artwork: '', seconds: 540 } }))).toBe(9);
    // From a server that doesn't say: a few seconds a subtitle, not a written line's twenty.
    expect(textMinutes(text({ lines: 300, video }))).toBe(20);
    expect(textMinutes(text({ lines: 12 }))).toBe(minutesFor(12));
  });

  it('says why each text is there', () => {
    expect(reasonLabel(text({ reason: 'due', stretch: ['ร่ม', 'ฝน'] }))).toBe('Uses 2 words you reviewed today');
    expect(reasonLabel(text({ reason: 'due', stretch: ['ร่ม'] }))).toBe('Uses 1 word you reviewed today');
    expect(reasonLabel(text({ reason: 'due' }))).toBe('Written around words you reviewed today');
    expect(reasonLabel(text({ reason: 'liked', topic: 'A scary tiger' }))).toBe('Because you liked "A scary tiger"');
    expect(reasonLabel(text({ reason: 'new' }))).toBe('Something new');
    expect(reasonLabel(text({ reason: 'asked' }))).toBe('You asked for this');
    expect(reasonLabel(text({ reason: 'story', episode: 7 }))).toBe('Episode 7');
    // A text written for a topic before the shelf.
    expect(reasonLabel(text({ reason: '' }))).toBe('Food stall');
  });

  it('places a story episode in its season, and says so on the last one', () => {
    expect(episodeLabel({ season: 2, season_episode: 3, season_length: 8 }, 11)).toBe('Episode 3 of 8');
    expect(episodeLabel({ season: 2, season_episode: 8, season_length: 8 }, 16)).toBe('Episode 8 of 8 (the finale)');
    // A server older than seasons sends none, and the card keeps the running number.
    expect(episodeLabel({}, 5)).toBe('Episode 5');
  });

  it('says what Play all goes through: the texts in Up next, without the story card episode', () => {
    expect(upNextSummary({ texts: [] })).toBeNull();
    expect(upNextSummary({ texts: [text({ lines: 12 })] })).toBe('1 text, 4 min');
    expect(upNextSummary({ texts: [text({ lines: 12 }), text({ lines: 6 })] })).toBe('2 texts, 6 min');
  });

  it('plays the story first, then the shelf in order', () => {
    const shelf = { story: null, texts: [text({ id: 3 }), text({ id: 5, lines: 12 })] };
    expect(playOrder(shelf)).toEqual([3, 5]);
    expect(playMinutes(shelf)).toBe(7);
    const withStory = { ...shelf, story: { id: 1, title: '', about: '', read: 0, last_recap: '', next: text({ id: 9 }), writing: false, failed: null } };
    expect(playOrder(withStory)).toEqual([9, 3, 5]);
    // Play all leaves the episode to its own card.
    expect(upNextOrder(withStory)).toEqual([3, 5]);
    expect(playMinutes(withStory)).toBe(7);
    expect(nextInOrder([9, 3, 5], 3)).toBe(5);
    expect(nextInOrder([9, 3, 5], 5)).toBeNull();
    expect(nextInOrder([9, 3, 5], 4)).toBeNull();
  });

  it("reads the learner's own texts after the shelf, a long one's parts in order, and leaves them out of Play all", () => {
    const shelf = { story: null, texts: [text({ id: 3 })], own: [text({ id: 11, reason: 'own' }), text({ id: 12, reason: 'own' })] };
    expect(playOrder(shelf)).toEqual([3, 11, 12]);
    expect(nextInOrder(playOrder(shelf), 11)).toBe(12);
    expect(upNextOrder(shelf)).toEqual([3]);
    expect(reasonLabel(text({ reason: 'own' }))).toBe('Your text');
    // A video's or an episode's text opens on Watch, with no recordings to read through.
    const watched = { ...shelf, own: [...shelf.own, text({ id: 13, reason: 'own', video: { id: 'dQw4w9WgXcQ', channel: '', generated: true } }), text({ id: 14, reason: 'own', podcast: { show: 'S', artwork: '' } })] };
    expect(playOrder(watched)).toEqual([3, 11, 12]);
    expect(isWatched(watched.own[3])).toBe(true);
    expect(reasonLabel(text({ reason: 'own', video: { id: 'dQw4w9WgXcQ', channel: 'Easy Polish', generated: false } }))).toBe('Video from Easy Polish');
    expect(reasonLabel(text({ reason: 'own', podcast: { show: 'Polski z Anią', artwork: '' } }))).toBe('Podcast: Polski z Anią');
  });

  it('steps the length and holds it at the ends', () => {
    expect(stepLength(8, 'shorter')).toBe(6);
    expect(stepLength(8, 'longer')).toBe(12);
    expect(stepLength(6, 'shorter')).toBe(6);
    expect(stepLength(12, 'longer')).toBe(12);
    expect(stepLength(8, 'same')).toBe(8);
  });
});

describe('the grammar dial', () => {
  it('steps the allowance for grammar not marked and holds it between 1 and 4', () => {
    expect(stepGrammarUses(2, 'harder')).toBe(3);
    expect(stepGrammarUses(2, 'simpler')).toBe(1);
    expect(stepGrammarUses(2, 'same')).toBe(2);
    expect(stepGrammarUses(4, 'harder')).toBe(4);
    expect(stepGrammarUses(1, 'simpler')).toBe(1);
  });

  it('says what a step means, and nothing for Same', () => {
    expect(grammarStepNote(2, 2, 'same')).toBeNull();
    expect(grammarStepNote(2, 3, 'harder')).toBe("Texts can use grammar you haven't marked 3 times, up from 2.");
    expect(grammarStepNote(2, 1, 'simpler')).toBe("Texts can use grammar you haven't marked once, down from 2.");
    expect(grammarStepNote(4, 4, 'harder')).toBe("That's as far as it goes: 4 times a text.");
    expect(grammarStepNote(1, 1, 'simpler')).toBe("That's as low as it goes: once a text.");
  });

  it('offers Practice only while fewer than the limit are practiced', () => {
    const list = (states: ('practice' | 'avoid' | 'normal' | 'unset')[]): GrammarList => ({
      max_practice: 2,
      points: states.map((state, i) => ({ id: `es.p${i}`, name: `P${i}`, note: '', example: '', state })),
    });
    expect(hasPracticeRoom(list(['practice', 'normal', 'unset']))).toBe(true);
    expect(hasPracticeRoom(list(['practice', 'practice', 'unset']))).toBe(false);
  });
});

describe('Surprise me', () => {
  const ideas = ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((name) => ({ name, fit: 1 }));

  it('picks from the five best-fitting ideas', () => {
    expect(surprisePick(ideas, () => 0)).toBe('a');
    expect(surprisePick(ideas, () => 0.999)).toBe('e');
  });

  it('takes the only idea left, and nothing when there are none', () => {
    expect(surprisePick([{ name: 'a', fit: 0.5 }], () => 0.7)).toBe('a');
    expect(surprisePick([], () => 0.5)).toBeNull();
  });
});

describe('ownByTab', () => {
  it('keeps pasted texts on Read and puts videos and episodes on Listen, each in its own row, in order', () => {
    const own = [
      text({ id: 1 }),
      text({ id: 2, video: { id: 'abc', channel: 'C', generated: false } }),
      text({ id: 3, podcast: { show: 'S', artwork: '' } }),
      text({ id: 4 }),
      text({ id: 5, video: { id: 'def', channel: 'C', generated: true } }),
    ];
    const split = ownByTab({ own });
    expect(split.read.map((t) => t.id)).toEqual([1, 4]);
    expect(split.videos.map((t) => t.id)).toEqual([2, 5]);
    expect(split.episodes.map((t) => t.id)).toEqual([3]);
  });
  it('is empty everywhere for a server older than own texts', () => {
    expect(ownByTab({})).toEqual({ read: [], videos: [], episodes: [] });
  });
});

describe('watchedCover', () => {
  it("names a video's channel and an episode's show", () => {
    expect(watchedCover(text({ video: { id: 'abc', channel: 'Easy Thai', generated: false } }))).toEqual({ kind: 'Video', meta: 'Easy Thai' });
    expect(watchedCover(text({ podcast: { show: 'Thai Talk', artwork: '' } }))).toEqual({ kind: 'Podcast', meta: 'Thai Talk' });
  });
});

describe('makingByTab', () => {
  const w = (over: Partial<Shelf['writing'][number]>): Shelf['writing'][number] => ({ topic: 'T', reason: 'own', form: 'story', ...over });

  it('puts a video and an episode being translated in their own rows, and a pasted text on Read', () => {
    const split = makingByTab({ writing: [w({ watch: 'video' }), w({ watch: 'podcast' }), w({}), w({ reason: 'asked' })] });
    expect(split.videos).toHaveLength(1);
    expect(split.episodes).toHaveLength(1);
    expect(split.read).toHaveLength(1);
  });
});

describe('readAlongKeys', () => {
  const ep = (feed?: string, guid?: string) => text({ podcast: { show: 'S', title: 'T', artwork: '', ...(feed ? { feed } : {}), ...(guid ? { guid } : {}) } as ShelfText['podcast'] });

  it('names each prepared episode by the key Continue listening matches', () => {
    expect([...readAlongKeys([ep('f1', 'g1'), ep('f2', 'g2')])]).toEqual(['episode:f1#g1', 'episode:f2#g2']);
  });

  it('leaves out a video and an episode without a feed or guid', () => {
    expect(readAlongKeys([text(), ep(undefined, 'g'), ep('f')]).size).toBe(0);
  });
});
