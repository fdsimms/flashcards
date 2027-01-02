// Podcasts (docs/read-and-listen/architecture.md, "Podcasts"): an episode's published transcript read
// as a text while the episode plays (server/reader podcast.py). The shows used before, kept on the
// phone for the add screen, and what the screens say about shows and episodes. Pure, so it's tested;
// podcastStorage.ts keeps the list. Nothing here grades a card.
import type { GlossLanguage, PodcastFollow, PodcastShow } from './api';
import { isKnownLanguage } from './languages';
import { itemState } from './library';

/** How many shows used before the add screen remembers, newest first. */
export const REMEMBERED_SHOWS = 8;

export type RememberedShow = Pick<PodcastShow, 'title' | 'author' | 'feed' | 'artwork'> & {
  /** When an episode of it was last added (epoch ms). */
  usedAt: number;
};

/** An episode skips as a podcast app does: back 15 seconds, forward 30. Watch's player and Up Next's both do (EpisodePane, useReaderPlayer). */
export const EPISODE_BACK_SECONDS = 15;
export const EPISODE_FORWARD_SECONDS = 30;

/** The most shows followed at once; the server refuses more (podcast_store.MAX_FOLLOWS). */
export const MAX_FOLLOWS = 40;

/** The list with `show` at the top (once, by its feed), the newest `REMEMBERED_SHOWS`. */
export function rememberShow(list: readonly RememberedShow[], show: RememberedShow): RememberedShow[] {
  return [show, ...list.filter((s) => s.feed !== show.feed)].slice(0, REMEMBERED_SHOWS);
}

/** What the phone kept, read leniently: anything unreadable is dropped. */
export function parseShows(raw: unknown): RememberedShow[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): RememberedShow[] => {
    if (!x || typeof x !== 'object') return [];
    const { title, author, feed, artwork, usedAt } = x as Record<string, unknown>;
    if (typeof title !== 'string' || typeof feed !== 'string' || !feed || typeof usedAt !== 'number') return [];
    return [{ title, author: typeof author === 'string' ? author : '', feed, artwork: typeof artwork === 'string' ? artwork : '', usedAt }];
  }).slice(0, REMEMBERED_SHOWS);
}

/** The shows used before that aren't followed: a followed show is listed under Following instead. */
export const unfollowed = (list: readonly RememberedShow[], followed: readonly { feed: string }[]): RememberedShow[] =>
  list.filter((s) => !followed.some((f) => f.feed === s.feed));

/** The followed shows listed under `language`: Listen shows a language's own shows only. */
export const followedIn = (list: readonly PodcastFollow[], language: GlossLanguage): PodcastFollow[] => list.filter((f) => f.language === language);

/** The followed shows the phone kept from the server's list, read leniently: anything unreadable is dropped. */
export function parseFollows(raw: unknown): PodcastFollow[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((x): PodcastFollow[] => {
    if (!x || typeof x !== 'object') return [];
    const { title, author, feed, artwork, seen_guid, language } = x as Record<string, unknown>;
    if (typeof title !== 'string' || typeof feed !== 'string' || !feed) return [];
    return [{ title, author: typeof author === 'string' ? author : '', feed, artwork: typeof artwork === 'string' ? artwork : '', seen_guid: typeof seen_guid === 'string' ? seen_guid : '',
      // A copy from before shows had a language: the server files those under Thai too.
      language: (typeof language === 'string' && isKnownLanguage(language) ? language : 'th') }];
  }).slice(0, MAX_FOLLOWS);
}

/** A search result's line about its transcripts, or null when its feed wasn't read. */
export function transcriptsLabel(t: PodcastShow['transcripts']): string | null {
  if (t === 'most') return 'Most episodes have a transcript';
  if (t === 'some') return 'Some episodes have a transcript';
  if (t === 'none') return 'No transcripts';
  return null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "Nov 24" and "12 min" on two lines for an episode: when it came out (in the phone's zone) and how long it is. */
export function episodeDetail(e: { published?: string | null; seconds?: number | null }, now: Date): string {
  const parts: string[] = [];
  if (e.published) {
    const d = new Date(e.published);
    if (!Number.isNaN(d.getTime())) parts.push(`${MONTHS[d.getMonth()]} ${d.getDate()}${d.getFullYear() === now.getFullYear() ? '' : `, ${d.getFullYear()}`}`);
  }
    if (e.seconds) parts.push(`${Math.max(1, Math.round(e.seconds / 60))} min`);
  return parts.join('\n');
}

/** The newest episode with a transcript, to remember with the show. */
export const newestWithTranscript = (episodes: readonly { guid: string; transcript: boolean }[]): string | undefined => episodes.find((e) => e.transcript)?.guid;

/**
 * The episodes with a transcript that came out after `seen`, the newest one with a transcript when the
 * show was last opened (newest first, as a feed lists them). A show followed before it had any has
 * `seen` empty, so each is new. A `seen` no longer in the feed can't be counted from, so none are.
 */
export function newEpisodeGuids(episodes: readonly { guid: string; transcript: boolean }[], seen: string): string[] {
  const guids = episodes.filter((e) => e.transcript).map((e) => e.guid);
  if (!seen) return guids;
  const at = guids.indexOf(seen);
  return at < 0 ? [] : guids.slice(0, at);
}

/** What a followed show's row says about its new episodes, or null when it has none. */
export function newEpisodesLabel(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? 'New episode with a transcript' : `${count} new episodes with transcripts`;
}

/** Whether what was typed is a link (a feed or an Apple Podcasts link) rather than words to search for. */
export const isLink = (text: string): boolean => /^https?:\/\/\S+$/i.test(text.trim());

type ListedEpisode = { published?: string | null; seconds?: number | null; transcript: boolean; transcribe_usd?: number | null; translate_usd?: number | null; text_id?: number | null; preparing?: boolean };

/** How an episode's price to transcribe is said: "$0.52". */
export const transcribePrice = (usd: number): string => `$${usd.toFixed(2)}`;

/** Whether an episode can be picked: it has a transcript, or it can be transcribed. */
export const canPick = (e: ListedEpisode): boolean => e.transcript || e.transcribe_usd != null;

/** What transcribing an episode costs with translating it, which is what adding it after comes to. A server from before `translate_usd` gives the transcribing alone. */
export const transcribeTotal = (e: { transcribe_usd?: number | null; translate_usd?: number | null }): number => (e.transcribe_usd ?? 0) + (e.translate_usd ?? 0);

/** "31 minutes of audio, about $0.52", or the price alone where the length isn't known. */
function audioPrice(seconds: number | null | undefined, usd: number): string {
  const price = transcribePrice(usd);
  if (!seconds) return `About ${price}`;
  const minutes = Math.max(1, Math.round(seconds / 60));
  return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} of audio, about ${price}`;
}

/** How long Azure takes, said while it does. */
export const TRANSCRIBE_TIME = 'About a minute for a half-hour episode.';

/** Shown when a transcription the phone was waiting for is neither going nor done, which happens when the server restarted meanwhile. */
export const TRANSCRIBE_LOST = "Couldn't transcribe the episode. The server lost track of it, probably because it restarted. Try again.";

/** What the confirmation says before an episode transcribed before each word's time was kept is transcribed again (Watch). */
export const transcribeAgainAsk = ({ seconds, usd }: { seconds?: number | null; usd: number }): string =>
  `${audioPrice(seconds, usd)} with Azure and Claude. You pay when you tap Transcribe again.\n\nEach word will light when it's said. Lines that come out different are translated again, and any explanations you asked for on them are removed.`;

/** Why an episode asked to be transcribed again wasn't, once the server isn't at it anymore, or null when it was: it's offered (`transcribe_again_usd`) only until it has been. */
export const transcribeAgainFailure = (text: { transcribe_again_usd?: number | null; transcribe_error?: string }): string | null =>
  text.transcribe_again_usd == null ? null : text.transcribe_error ?? TRANSCRIBE_LOST;

/** What the confirmation says before an episode is transcribed, which also adds it to Listen. */
export function transcribeAsk(e: ListedEpisode): string {
  return `${audioPrice(e.seconds, transcribeTotal(e))} with Azure and Claude. You pay when you tap Transcribe, and it's added to Listen when it's ready. A transcript is made once and kept.`;
}

/** The episode's text when it can be read along now (made, and not being remade), else null. ReadPodcast and Now Playing both open Watch on it. */
export const readableTextId = (e: ListedEpisode | undefined): number | null => (e && e.text_id != null && !e.preparing ? e.text_id : null);

/**
 * Now Playing's Read along button and the line under it, from the episode's state on the server
 * (`undefined` while it isn't known: not read yet, or the server can't be reached). The labels are
 * the ones EpisodeDetail gives the same states. A ready episode (`watch` is its text) opens Watch
 * directly; every other state opens the show at that episode, which checks or asks for the price
 * (ReadPodcast `openShow`), so nothing is paid for without the price shown first. `help` is empty
 * where the button says it all (ready, or not known yet).
 */
export function readAlongAsk(e: ListedEpisode | undefined): { label: string; help: string; disabled: boolean; watch: number | null } {
  if (!e) return { label: 'Read along', help: '', disabled: false, watch: null };
  const state = itemState({ textId: e.text_id, preparing: e.preparing });
  if (state === 'ready') return { label: 'Read along', help: '', disabled: false, watch: readableTextId(e) };
  if (state === 'preparing') return { label: 'Being prepared', help: 'The transcript will be ready to read along in a few minutes.', disabled: true, watch: null };
  if (e.transcript) return { label: 'Add to Listen', help: "This episode has a transcript. You'll see how much of it you'd understand before adding it.", disabled: false, watch: null };
  if (e.transcribe_usd != null) {
    const price = transcribePrice(transcribeTotal(e));
    return { label: `Transcribe for reading along (${price})`, help: "This show's feed has no transcript for this episode.", disabled: false, watch: null };
  }
  return { label: 'Read along', help: "This show's feed has no transcript for this episode, so it can't be read along.", disabled: true, watch: null };
}

/** Episodes scored in one request (the server's `MAX_KNOWN` is 10), a few at a time so the first tags come quickly. */
export const KNOWN_BATCH = 5;
/** The most episodes of one show scored while its list is open: the newest, since a long feed's old episodes are rarely picked. */
export const KNOWN_MOST = 60;

/**
 * The episodes to score for their "% known" tag (docs/read-and-listen/architecture.md, "How much you'd know"), in
 * batches of `KNOWN_BATCH`: those with a transcript, in the feed's order (newest first), up to `KNOWN_MOST`, less any
 * already scored.
 */
export function knownBatches(episodes: readonly { guid: string; transcript: boolean }[], scored: ReadonlySet<string>): string[][] {
  const todo = episodes.filter((e) => e.transcript).slice(0, KNOWN_MOST).map((e) => e.guid).filter((g) => !scored.has(g));
  const out: string[][] = [];
  for (let i = 0; i < todo.length; i += KNOWN_BATCH) out.push(todo.slice(i, i + KNOWN_BATCH));
  return out;
}

/**
 * Where a show page's Play button starts (docs/read-and-listen/architecture.md, "A show's page"): the
 * episode started most lately and not finished (Resume), else the first not yet played (Play). Episodes
 * come in the list's sort; one with no audio can't be played. Null when nothing can.
 */
export function showPlayFrom<E extends { guid: string; audio?: string | null; marked?: boolean }>(
  episodes: readonly E[],
  place: (guid: string) => { at: number; finished: boolean; updatedAt: number } | undefined,
): { episode: E; resume: boolean } | null {
  let started: { episode: E; at: number } | null = null;
  for (const e of episodes) {
    const p = place(e.guid);
    if (!e.audio || !p || p.finished || p.at <= 0) continue;
    if (!started || p.updatedAt > started.at) started = { episode: e, at: p.updatedAt };
  }
  if (started) return { episode: started.episode, resume: true };
  const next = episodes.find((e) => e.audio && !e.marked && !place(e.guid)?.finished);
  return next ? { episode: next, resume: false } : null;
}
