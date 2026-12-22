import React, { useState } from 'react';
import { View } from 'react-native';
import { firstRows } from '../../core/renderWindow';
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
import { useStableCallback } from '../useStableCallback';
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

type ShowRowProps = {
  episode: Episode;
  first: boolean;
  /** Where it stopped, for its play button. */
  place: EpisodePlace | undefined;
  /** How much of it the deck knows, once scored. */
  share: number | null | undefined;
  /** Its download tag, in parts so an unchanged one doesn't redraw the row. */
  downloadText: string | null | undefined;
  downloadSpoken: string | undefined;
  selecting: boolean;
  picked: boolean;
  /** Slid open to Select. */
  open: boolean;
  onOpenChange: (guid: string, open: boolean) => void;
  /** Swiping it: picks it, starting to select if need be. */
  onPick: (guid: string) => void;
  onToggle: (guid: string) => void;
  onOpen: (e: Episode) => void;
  onPlay: (e: Episode) => void;
  onMenu: (e: Episode) => void;
};

/**
 * One episode's row with the swipe that selects it. Memoized, on values and callbacks that keep their
 * identity, so picking one redraws that row and not the whole list.
 */
const ShowRow = React.memo(function ShowRow({ episode: e, first, place, share, downloadText, downloadSpoken, selecting, picked, open, onOpenChange, onPick, onToggle, onOpen, onPlay, onMenu }: ShowRowProps) {
  const c = useTheme();
  const state = itemState({ textId: e.text_id, preparing: e.preparing });
  // Tapping a row that's slid open closes it; while selecting, a tap picks it.
  const tap = () => {
    if (open) onOpenChange(e.guid, false);
    else if (selecting) onToggle(e.guid);
    else onOpen(e);
  };
  return (
    <PaintRow id={e.guid}>
      <SwipeToReveal
        open={open}
        onOpenChange={(to) => onOpenChange(e.guid, to)}
        onFullSwipe={() => onPick(e.guid)}
        width={SWIPE_WIDTH}
        action={<SwipeAction icon="checkmark.circle" label="Select" accessibilityLabel={`Select ${e.title}`} onPress={() => onPick(e.guid)} />}
      >
        <EpisodeRow
          first={first}
          title={e.title}
          date={episodeDetail({ published: e.published }, new Date())}
          status={state === 'preparing' ? 'Being prepared' : state === 'ready' ? 'On Listen' : canPick(e) ? null : 'No transcript'}
          pill={playPill({ marked: !!e.marked, place, seconds: e.seconds, audio: !!e.audio })}
          known={share == null ? null : knownLook(knownTag(share), c)}
          download={downloadSpoken === undefined ? null : { text: downloadText ?? null, spoken: downloadSpoken }}
          disabled={!selecting && state === 'idle' && !canPick(e)}
          selecting={selecting}
          picked={picked}
          onOpen={tap}
          onPlay={e.audio ? () => onPlay(e) : undefined}
          onMenu={e.audio ? () => onMenu(e) : undefined}
          onPick={() => onToggle(e.guid)}
        />
      </SwipeToReveal>
    </PaintRow>
  );
});

/**
 * A show's episodes on its page (docs/read-and-listen/architecture.md, "A show's page"): each says how much
 * of it the deck knows, whether it's downloaded, how much is left, and whether it's on Listen or being
 * prepared. A tap opens it (EpisodeDetail), and its play button (EpisodeRow) plays it at once in Up Next. Swiping one
 * to the left starts selecting several, with it picked: a tap then picks or drops a row, and its play
 * button makes way for the selection dot, which a held drag down the column paints. While a batch is checked
 * or prepared its progress and review show here in place of the list.
 */
export function ShowEpisodeList({ listed, known, fresh, batch, select, limit, onOpen, places, onPlay, onMenu, markOf, view, onView, archived, isDownloaded }: {
  listed: PodcastEpisodes;
  /** How much of each episode the deck knows, once the server has scored it (useEpisodeKnown). */
  known: ReadonlyMap<string, number | null>;
  /** The episodes that were new when the show was opened (a followed show), listed apart from the rest. */
  fresh: ReadonlySet<string>;
  batch: ReturnType<typeof usePrepareBatch>;
  select: RowSelection;
  /** How many rows to draw (useRenderWindow). */
  limit: number;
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
  const openChange = useStableCallback((guid: string, open: boolean) => setOpenGuid(open ? guid : null));
  const pick = useStableCallback((guid: string) => { setOpenGuid(null); if (select.selecting) select.toggle(guid); else select.start(guid); });
  const open = useStableCallback(onOpen);
  const play = useStableCallback(onPlay);
  const menu = useStableCallback(onMenu);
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
  const left = skippedNote(batch.skipped);
  const rows = (items: readonly Episode[]) => (
    <Group>
      {items.map((e, i) => {
        // Where it stopped is on the play button, so the mark only says it's on this iPhone or on its way.
        const mark = markOf(listed.show.feed, e.guid, null);
        return (
          <ShowRow
            key={e.guid}
            episode={e}
            first={i === 0}
            place={placeOf(places, listed.show.feed, e.guid)}
            share={known.get(e.guid)}
            downloadText={mark?.icon === 'arrow.down.circle' ? mark.text : null}
            downloadSpoken={mark?.spoken}
            selecting={select.selecting}
            picked={select.selected.has(e.guid)}
            open={openGuid === e.guid}
            onOpenChange={openChange}
            onPick={pick}
            onToggle={select.toggle}
            onOpen={open}
            onPlay={play}
            onMenu={menu}
          />
        );
      })}
    </Group>
  );
  const shown = shownEpisodes(listed, view, places, archived, isDownloaded, known);
  const [newOnes, earlier] = firstRows(shown.filter((e) => fresh.has(e.guid)), shown.filter((e) => !fresh.has(e.guid)), limit);
  return (
    <>
      <EpisodeViewBar sort={view.sort} filter={view.filter} sorts={SORTS} filters={FILTERS} defaultFilter="all" onSort={(sort) => onView({ ...view, sort })} onFilter={(filter) => onView({ ...view, filter })} shown={shown.length} total={listed.episodes.length} />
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
      ) : shown.length ? rows(earlier) : <Help>{emptyLine(view.filter)}</Help>}
    </>
  );
}

/** The episodes a show's list shows now, in its order: what Select's All picks. */
export function shownEpisodes(listed: PodcastEpisodes, view: EpisodeView, places: readonly EpisodePlace[], archived: ReadonlySet<string>, isDownloaded: (guid: string) => boolean, known: ReadonlyMap<string, number | null>): Episode[] {
  const marked = new Set(listed.episodes.filter((e) => e.marked).map((e) => e.guid));
  return viewEpisodes(listed.episodes, view, { place: (guid) => placeOf(places, listed.show.feed, guid), downloaded: isDownloaded, archived, marked: (guid) => marked.has(guid), known: (guid) => known.get(guid) ?? undefined });
}
