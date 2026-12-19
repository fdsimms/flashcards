import React, { useState } from 'react';
import { View } from 'react-native';
import type { PodcastEpisodes } from '../../reader/api';
import { placeLabel, placeOf, type EpisodePlace } from '../../reader/episodePlaces';
import { emptyLine, FILTERS, SORTS, viewEpisodes, type EpisodeView } from '../../reader/episodeView';
import { itemState, skippedNote } from '../../reader/library';
import { knownTag } from '../../reader/ownText';
import { canPick, episodeRowDetail } from '../../reader/podcasts';
import { Group, Help, NavRow, SwipeAction, SwipeToReveal, Text, TextButton } from '../kit';
import { PaintRow } from '../PaintSelection';
import { space, type, useTheme } from '../theme';
import type { RowSelection } from '../useRowSelection';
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
 * prepared. A tap opens it (EpisodeDetail), and its play button plays it at once in Up Next. Swiping one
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
  /** Where each episode stopped, for its row's Played or time left. */
  places: readonly EpisodePlace[];
  /** Plays it now in Up Next, prepared or not; the menu offers Play Next and Play Later too. */
  onPlay: (e: Episode) => void;
  onMenu: (e: Episode) => void;
  /** Its row's tag: downloaded or downloading, and where it stopped (useEpisodeDownloadActions). */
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
        const detail = episodeRowDetail(e, now);
        // Downloaded, Played, or how much is left, as its own tag rather than one more part of the detail line.
        const mark = markOf(listed.show.feed, e.guid, e.marked ? 'Played' : placeLabel(placeOf(places, listed.show.feed, e.guid)));
        const markTag = mark ? [{ text: mark.text, accessibilityLabel: mark.spoken, icon: mark.icon, color: mark.quiet ? c.textSecondary : c.accentInk, fill: mark.quiet ? c.fill : c.accentFill }] : [];
        // How much of it the deck knows, first, once the server has scored it.
        const share = known.get(e.guid);
        const knownTags = share == null ? [] : [knownLook(knownTag(share), c)];
        const badge = [...knownTags, ...markTag];
        const picked = select.selected.has(e.guid);
        // While selecting, the play button is the row's selection dot.
        const trailing = select.selecting
          ? { action: { icon: picked ? 'checkmark.circle.fill' as const : 'circle' as const, label: picked ? `Deselect ${e.title}` : `Select ${e.title}`, onPress: () => select.toggle(e.guid) } }
          : e.audio ? { action: { icon: 'play.fill' as const, label: `Play ${e.title}`, onPress: () => onPlay(e) }, onLongPress: () => onMenu(e) } : {};
        // Tapping a row that's slid open closes it; while selecting, a tap picks it.
        const tap = (go: () => void) => () => {
          if (openGuid === e.guid) setOpenGuid(null);
          else if (select.selecting) select.toggle(e.guid);
          else go();
        };
        const status = state === 'preparing' ? 'Being prepared' : state === 'ready' ? 'On Listen' : null;
        const row = (
          <NavRow
            first={i === 0}
            label={e.title}
            badge={badge}
            detail={[status, detail].filter(Boolean).join('\n')}
            working={state === 'preparing' && !select.selecting}
            disabled={!select.selecting && state === 'idle' && !canPick(e)}
            onPress={tap(() => onOpen(e))}
            {...trailing}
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
