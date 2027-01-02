import { describe, expect, it } from 'vitest';
import { canPick, episodeDetail, KNOWN_BATCH, KNOWN_MOST, knownBatches, followedIn, isLink, MAX_FOLLOWS, newEpisodeGuids, newEpisodesLabel, newestWithTranscript, parseFollows, parseShows, REMEMBERED_SHOWS, readAlongAsk, rememberShow, showPlayFrom, TRANSCRIBE_LOST, transcribeAgainAsk, transcribeAgainFailure, transcribeAsk, transcriptsLabel, unfollowed, type RememberedShow } from '../../src/reader/podcasts';

const show = (feed: string, usedAt = 1): RememberedShow => ({ title: feed, author: '', feed, artwork: '', usedAt });

describe('podcasts', () => {
  it('remembers a show once, newest first, up to a few', () => {
    let list: RememberedShow[] = [];
    for (let i = 0; i < REMEMBERED_SHOWS + 2; i++) list = rememberShow(list, show(`f${i}`, i));
    expect(list).toHaveLength(REMEMBERED_SHOWS);
    expect(list[0].feed).toBe(`f${REMEMBERED_SHOWS + 1}`);
    list = rememberShow(list, show('f5', 99));
    expect(list.filter((s) => s.feed === 'f5')).toHaveLength(1);
    expect(list[0]).toMatchObject({ feed: 'f5', usedAt: 99 });
  });

  it('reads what the phone kept leniently', () => {
    expect(parseShows([{ title: 'A', feed: 'https://x/f', usedAt: 3, newestGuid: 'g' }, { title: 'B' }, null, 'x'])).toEqual([
      { title: 'A', author: '', feed: 'https://x/f', artwork: '', usedAt: 3 },
    ]);
    expect(parseShows({})).toEqual([]);
  });

  it('says what a show has and when an episode came out', () => {
    expect(transcriptsLabel('most')).toBe('Most episodes have a transcript');
    expect(transcriptsLabel('none')).toBe('No transcripts');
    expect(transcriptsLabel(null)).toBeNull();
    const now = new Date(2026, 10, 28, 12);
    expect(episodeDetail({ published: new Date(2026, 10, 24, 9).toISOString(), seconds: 730 }, now)).toBe('Nov 24\n12 min');
    expect(episodeDetail({ published: new Date(2025, 0, 3, 9).toISOString(), seconds: null }, now)).toBe('Jan 3, 2025');
    expect(episodeDetail({}, now)).toBe('');
  });

  it('finds the newest episode with a transcript', () => {
    const episodes = [{ guid: 'new', transcript: false }, { guid: 'mid', transcript: true }];
    expect(newestWithTranscript(episodes)).toBe('mid');
    expect(newestWithTranscript([{ guid: 'a', transcript: false }])).toBeUndefined();
  });

  it('counts the episodes with a transcript that came out after the one last seen', () => {
    const feed = [{ guid: 'e4', transcript: true }, { guid: 'e3', transcript: false }, { guid: 'e2', transcript: true }, { guid: 'e1', transcript: true }];
    expect(newEpisodeGuids(feed, 'e2')).toEqual(['e4']);
    expect(newEpisodeGuids(feed, 'e4')).toEqual([]);
    expect(newEpisodeGuids(feed, 'e1')).toEqual(['e4', 'e2']);
    // Followed before it had a transcript: each is new. A guid that left the feed can't be counted from.
    expect(newEpisodeGuids(feed, '')).toEqual(['e4', 'e2', 'e1']);
    expect(newEpisodeGuids(feed, 'gone')).toEqual([]);
  });

  it('says how many new episodes a followed show has, or nothing', () => {
    expect(newEpisodesLabel(0)).toBeNull();
    expect(newEpisodesLabel(1)).toBe('New episode with a transcript');
    expect(newEpisodesLabel(3)).toBe('3 new episodes with transcripts');
  });

  it('lists a followed show once, under Following and not again under Used before', () => {
    const list = [show('a'), show('b'), show('c')];
    expect(unfollowed(list, [{ feed: 'b' }]).map((s) => s.feed)).toEqual(['a', 'c']);
    expect(unfollowed(list, [])).toHaveLength(3);
  });

  it('reads the followed shows the phone kept leniently', () => {
    expect(parseFollows([{ title: 'A', feed: 'https://x/f', seen_guid: 'g' }, { title: 'B', feed: '' }, { feed: 'https://y/f' }, null])).toEqual([
      { title: 'A', author: '', feed: 'https://x/f', artwork: '', seen_guid: 'g', language: 'th' },
    ]);
    expect(parseFollows([{ title: 'A', feed: 'f', language: 'pl' }, { title: 'B', feed: 'g', language: 'zz' }]).map((f) => f.language)).toEqual(['pl', 'th']);
    expect(parseFollows({})).toEqual([]);
    expect(parseFollows(Array.from({ length: MAX_FOLLOWS + 3 }, (_, i) => ({ title: 't', feed: `f${i}` })))).toHaveLength(MAX_FOLLOWS);
  });

  it('lists a language only the shows followed in it', () => {
    const f = (feed: string, language: 'th' | 'pl') => ({ title: feed, author: '', feed, artwork: '', seen_guid: '', language });
    expect(followedIn([f('a', 'th'), f('b', 'pl'), f('c', 'th')], 'th').map((x) => x.feed)).toEqual(['a', 'c']);
    expect(followedIn([f('a', 'th')], 'pl')).toEqual([]);
  });

  it('tells a link from words to search for', () => {
    expect(isLink(' https://podcasts.apple.com/pl/podcast/x/id1 ')).toBe(true);
    expect(isLink('polski z anią')).toBe(false);
  });
});

describe('transcribing an episode', () => {
  it('can be picked with a transcript or a price', () => {
    expect(canPick({ transcript: false, transcribe_usd: 0.1 })).toBe(true);
    expect(canPick({ transcript: false })).toBe(false);
  });

  it('asks with the length and the price of transcribing and translating', () => {
    expect(transcribeAsk({ seconds: 1860, transcript: false, transcribe_usd: 0.52, translate_usd: 0.08 })).toBe(
      "31 minutes of audio, about $0.60 with Azure and Claude. You pay when you tap Transcribe, and it's added to Listen when it's ready. A transcript is made once and kept.",
    );
    expect(transcribeAsk({ transcript: false, transcribe_usd: 0.2 }).startsWith('About $0.20')).toBe(true);
  });

  it('asks again with what it costs, what it gives and what is lost', () => {
    expect(transcribeAgainAsk({ seconds: 815, usd: 0.41 })).toBe(
      "14 minutes of audio, about $0.41 with Azure and Claude. You pay when you tap Transcribe again.\n\nEach word will light when it's said. Lines that come out different are translated again, and any explanations you asked for on them are removed.",
    );
    expect(transcribeAgainAsk({ seconds: 50, usd: 0.02 }).startsWith('1 minute of audio, about $0.02')).toBe(true);
    expect(transcribeAgainAsk({ usd: 0.41 }).startsWith('About $0.41 with')).toBe(true);
  });

  it('knows one that was asked for again and failed from one that was done', () => {
    // Done: there's nothing left to gain, so the server doesn't offer it.
    expect(transcribeAgainFailure({})).toBeNull();
    expect(transcribeAgainFailure({ transcribe_again_usd: 0.41, transcribe_error: 'Azure is busy.' })).toBe('Azure is busy.');
    expect(transcribeAgainFailure({ transcribe_again_usd: 0.41 })).toBe(TRANSCRIBE_LOST);
  });
});

describe('Now Playing\'s Read along', () => {
  it('says what tapping it does for each state of the episode', () => {
    expect(readAlongAsk({ transcript: true, text_id: 4 })).toMatchObject({ label: 'Read along', disabled: false, help: '', watch: 4 });
    expect(readAlongAsk({ transcript: true, text_id: 4, preparing: true })).toMatchObject({ label: 'Being prepared', disabled: true });
    expect(readAlongAsk({ transcript: true })).toMatchObject({ label: 'Add to Listen', disabled: false, watch: null });
    expect(readAlongAsk({ transcript: true, text_id: 4, preparing: true }).watch).toBeNull();
    const priced = readAlongAsk({ transcript: false, transcribe_usd: 0.54 });
    expect(priced.label).toBe('Transcribe for reading along ($0.54)');
    expect(priced.help).toBe("This show's feed has no transcript for this episode.");
    expect(priced.disabled).toBe(false);
    expect(readAlongAsk({ transcript: false })).toMatchObject({ label: 'Read along', disabled: true });
  });

  it('stays a plain, enabled Read along while the state is unknown', () => {
    expect(readAlongAsk(undefined)).toMatchObject({ label: 'Read along', disabled: false, help: '', watch: null });
  });
});

describe("scoring a show's episodes", () => {
  it('asks for those with a transcript, newest first, a batch at a time, up to the most, less those scored', () => {
    const episodes = Array.from({ length: KNOWN_MOST + 10 }, (_, i) => ({ guid: `e${i}`, transcript: i !== 1 }));
    const batches = knownBatches(episodes, new Set(['e0']));
    expect(batches[0]).toEqual(['e2', 'e3', 'e4', 'e5', 'e6']);
    expect(batches.every((b) => b.length <= KNOWN_BATCH)).toBe(true);
    // The newest KNOWN_MOST with a transcript (e1 has none, so they run to e60), less e0, already scored.
    expect(batches.flat()).toHaveLength(KNOWN_MOST - 1);
    expect(batches.flat()).toContain(`e${KNOWN_MOST}`);
    expect(batches.flat()).not.toContain(`e${KNOWN_MOST + 1}`);
    expect(knownBatches([], new Set())).toEqual([]);
  });
});

describe("a show page's Play", () => {
  const ep = (guid: string, audio = 'https://x/a.mp3', marked = false) => ({ guid, audio, marked });
  const places: Record<string, { at: number; finished: boolean; updatedAt: number }> = {
    b: { at: 300, finished: false, updatedAt: 10 },
    c: { at: 120, finished: false, updatedAt: 20 },
    a: { at: 0, finished: true, updatedAt: 30 },
  };
  it('resumes the episode started most lately and not finished', () => {
    expect(showPlayFrom([ep('a'), ep('b'), ep('c')], (g) => places[g])).toEqual({ episode: ep('c'), resume: true });
  });
  it('plays the newest not yet played when none is started', () => {
    expect(showPlayFrom([ep('a'), ep('d', 'https://x/d.mp3', true), ep('e')], (g) => places[g])).toEqual({ episode: ep('e'), resume: false });
  });
  it('leaves out an episode with no audio, and has nothing when none can play', () => {
    expect(showPlayFrom([ep('c', '')], (g) => places[g])).toBeNull();
    expect(showPlayFrom([], () => undefined)).toBeNull();
  });
});
