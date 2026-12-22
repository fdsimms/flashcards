import React, { useState } from 'react';
import { View } from 'react-native';
import type { PodcastEpisodes } from '../../reader/api';
import { placeOf, type EpisodePlace } from '../../reader/episodePlaces';
import { playPill } from '../../reader/episodeRow';
import { emptyLine, FILTERS, SORTS, viewEpisodes, type EpisodeView } from '../../reader/episodeView';
import { itemState, skippedNote } from '../../reader/library';
import { knownTag } from '../../reader/ownText';
import { canPick, episodeDetail } from '../../reader/podcasts';
import { Group, Help, SwipeAction, SwipeToReveal, Text, TextButton } from '../kit';
import { PaintRow } from '../PaintSelection';
import { space, type, useTheme } from '../theme';
import type { RowSelection } from '../useRowSelection';
import { EpisodeRow } from './EpisodeRow';
import { EpisodeViewBar } from './EpisodeViewBar';
import { BatchProgress, BatchReview } from './LibraryBatch';
import type { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import type { usePrepareBatch } from './usePrepareBatch';

export type Episode = PodcastEpisodes['episodes'][number];

/** Wide enough for the Select panel's icon and name. */
const SWIPE_WIDTH = 92;

/** A "% known" tag's colors: green at a level Read & Listen writes for you, amber under what it writes at all, plain between. */
function knownLook(tag: ReturnType<typeof knownTag>, c: ReturnType<typeof useTheme>) {
  const [color, fill] = tag.band === 'easy' ? [c.goodInk, c.goodFill] : tag.band === 'hard' ? [c.warningInk, c.warningFill] : [c.text, c.fill];
  return { text: tag.text, color, fill };
}

/**
 * A show's episodes on its page (docs/read-and-listen/architecture.md, "A show's page"): each says how much
 * of it the deck knows, whether it's downloaded, how much is left, and whether it's on Listen or being
 * prepared. A tap opens it (EpisodeDetail), and its play button (EpisodeRow) plays it at once in Up Next. Swiping one
 * to the left starts selecting several, with it picked: a tap then picks or drops a row, and its play
 * button makes way for the selection dot, which a drag down the column paints. While a batch is checked
 * or prepared its progress and review show here in place of the list.
 */
export function ShowEpisodeList({ listed, known, fresh, batch, select, onOpen, places, onPlay, onMenu, markOf, view, onView, archived, isDownloaded }: {
  listed: PodcastEpisodes;
  /** How much of each episode the deck knows, once the server has scored it (useEpisodeKnown). */
  known: ReadonlyMap<string, number | null>;
  /** The episodes that were new when the show was opened (a followed show), listed apart from the rest. */
  fresh: ReadonlySet<string>;
  batch: ReturnType<typeof usePrepareBatch>;
  select: RowSelection;
  onOpen: (e: Episode) => void;
  /** Where each episode stopped, for its play button's Played or time left. */
  places: readonly EpisodePlace[];
  /** Plays it now in Up Next, prepared or not; the menu offers Play Next and Play Later too. */
  onPlay: (e: Episode) => void;
  onMenu: (e: Episode) => void;
  /** Whether it's downloaded or downloading (useEpisodeDownloadActions). */
  markOf: ReturnType<typeof useEpisodeDownloadActions>['mark'];
  /** The show's sort and filter, and what changes them (kept on the phone, per show). */
  view: EpisodeView;
  onView: (view: EpisodeView) => void;
  /** The episodes archived out of the list: shown only under the Archived filter. */
  archived: ReadonlySet<string>;
  isDownloaded: (guid: string) => boolean;
}) {
  const c = useTheme();
  // The row slid open to Select; only one at a time.
  const [openGuid, setOpenGuid] = useState<string | null>(null);
  if (batch.phase === 'checking' || batch.phase === 'adding') {
    return <BatchProgress label={batch.phase === 'checking' ? 'Checking episodes' : 'Preparing episodes'} done={batch.progress.done} total={batch.progress.total} />;
  }
  if (batch.phase === 'review') {
    return (
      <>
        <BatchReview checked={batch.checked} skipped={batch.skipped} />
        <TextButton label="Not now" onPress={batch.cancel} />
      </>
    );
  }
  const now = new Date();
  const left = skippedNote(batch.skipped);
  const rows = (items: readonly Episode[]) => (
    <Group>
      {items.map((e, i) => {
        const state = itemState({ textId: e.text_id, preparing: e.preparing });
        const pill = playPill({ marked: !!e.marked, place: placeOf(places, listed.show.feed, e.guid), seconds: e.seconds, audio: !!e.audio });
        // Where it stopped is on the play button, so the mark only says it's on this iPhone or on its way.
        const mark = markOf(listed.show.feed, e.guid, null);
        const download = mark ? { text: mark.icon === 'arrow.down.circle' ? mark.text : null, spoken: mark.spoken } : null;
        // How much of it the deck knows, once the server has scored it.
        const share = known.get(e.guid);
        const picked = select.selected.has(e.guid);
        // Tapping a row that's slid open closes it; while selecting, a tap picks it.
        const tap = () => {
          if (openGuid === e.guid) setOpenGuid(null);
          else if (select.selecting) select.toggle(e.guid);
          else onOpen(e);
        };
        const status = state === 'preparing' ? 'Being prepared' : state === 'ready' ? 'On Listen' : canPick(e) ? null : 'No transcript';
        const row = (
          <EpisodeRow
            first={i === 0}
            title={e.title}
            date={episodeDetail({ published: e.published }, now)}
            status={status}
            pill={pill}
            known={share == null ? null : knownLook(knownTag(share), c)}
            download={download}
            disabled={!select.selecting && state === 'idle' && !canPick(e)}
            selecting={select.selecting}
            picked={picked}
            onOpen={tap}
            onPlay={e.audio ? () => onPlay(e) : undefined}
            onMenu={e.audio ? () => onMenu(e) : undefined}
            onPick={() => select.toggle(e.guid)}
          />
        );
        const pickThis = () => { setOpenGuid(null); if (select.selecting) select.toggle(e.guid); else select.start(e.guid); };
        return (
          <PaintRow key={e.guid} id={e.guid}>
            <SwipeToReveal
              open={openGuid === e.guid}
              onOpenChange={(open) => setOpenGuid(open ? e.guid : null)}
              onFullSwipe={pickThis}
              width={SWIPE_WIDTH}
              action={<SwipeAction icon="checkmark.circle" label="Select" accessibilityLabel={`Select ${e.title}`} onPress={pickThis} />}
            >
              {row}
            </SwipeToReveal>
          </PaintRow>
        );
      })}
    </Group>
  );
  // The whole list, whatever the view leaves out: Played is a mark or a finished listen, as in each row's tag.
  const playedCount = listed.episodes.filter((e) => e.marked || placeOf(places, listed.show.feed, e.guid)?.finished).length;
  const shown = shownEpisodes(listed, view, places, archived, isDownloaded, known);
  const newOnes = shown.filter((e) => fresh.has(e.guid));
  const earlier = shown.filter((e) => !fresh.has(e.guid));
  return (
    <>
      <EpisodeViewBar sort={view.sort} filter={view.filter} sorts={SORTS} filters={FILTERS} defaultFilter="all" onSort={(sort) => onView({ ...view, sort })} onFilter={(filter) => onView({ ...view, filter })} progress={{ done: playedCount, total: listed.episodes.length, verb: 'played' }} shown={shown.length} total={listed.episodes.length} />
      {left ? <Help>{left}</Help> : null}
      {newOnes.length ? (
        <>
          <View style={{ gap: space.xs }}>
            <Text style={{ ...type.overline, color: c.textTertiary }}>New since you last looked</Text>
            {rows(newOnes)}
          </View>
          {earlier.length ? (
            <View style={{ gap: space.xs }}>
              <Text style={{ ...type.overline, color: c.textTertiary }}>Earlier</Text>
              {rows(earlier)}
            </View>
          ) : null}
        </>
      ) : shown.length ? rows(shown) : <Help>{emptyLine(view.filter)}</Help>}
    </>
  );
}

/** The episodes a show's list shows now, in its order: what Select's All picks. */
export function shownEpisodes(listed: PodcastEpisodes, view: EpisodeView, places: readonly EpisodePlace[], archived: ReadonlySet<string>, isDownloaded: (guid: string) => boolean, known: ReadonlyMap<string, number | null>): Episode[] {
  return viewEpisodes(listed.episodes, view, { place: (guid) => placeOf(places, listed.show.feed, guid), downloaded: isDownloaded, archived, marked: (guid) => listed.episodes.some((x) => x.guid === guid && x.marked), known: (guid) => known.get(guid) ?? undefined });
}
