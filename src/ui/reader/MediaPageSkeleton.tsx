import { Stack } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import { DEFAULT_VIDEO_VIEW, DEFAULT_VIEW, FILTERS, SORTS, VIDEO_FILTERS, VIDEO_SORTS, type EpisodeView, type VideoView } from '../../reader/episodeView';
import { Real, Waiting } from '../Ghost';
import { Group, Screen, Segments } from '../kit';
import { SheetSkeleton } from '../SheetScroll';
import { space } from '../theme';
import { EpisodeRow } from './EpisodeRow';
import { EpisodeViewBar } from './EpisodeViewBar';
import { MediaHeader } from './MediaHeader';
import { UpNextCard } from './UpNextCard';
import { VideoRow } from './VideoRow';

/** What the list that opened the page knows of it already (a followed show's, channel's or playlist's), so it's there from the start. */
export interface KnownMedia {
  title: string;
  author: string;
  uri: string;
}

const WHAT = { show: 'Podcast', channel: 'Channel', playlist: 'Playlist' } as const;

/**
 * A show's, a channel's or a playlist's page while its list is read. `of` picks the picture's color as the page itself
 * does, and `view` is the sort and filter this phone keeps for it. `started` is a show with an episode stopped partway.
 */
export function MediaPageSkeleton({ kind, of = '', known, view, started }: { kind: keyof typeof WHAT; of?: string; known?: KnownMedia; view?: EpisodeView | VideoView; started?: boolean }) {
  const show = kind === 'show';
  return (
    <Screen
      title={known?.title ?? WHAT[kind]}
      largeTitle={false}
      toolbar={<Stack.Toolbar placement="right"><Stack.Toolbar.Button icon="ellipsis.circle" accessibilityLabel="More" disabled onPress={nothing} /></Stack.Toolbar>}
    >
      <SheetSkeleton
        top={(
          <View style={{ gap: space.m }}>
            {/* The last line is how many there are, which only the list says. A channel's page has no lines. */}
            <MediaHeader kind={kind} of={of} known={!!known} uri={known?.uri} title={known?.title ?? ghostWords(18)} lines={kind === 'channel' ? [] : [known ? known.author : ghostWords(12), '31 episodes']} />
            {kind === 'channel' ? <Real><Segments options={[{ value: 'videos', label: 'Videos' }, { value: 'playlists', label: 'Playlists' }]} value="videos" onChange={nothing} /></Real> : null}
            <UpNextCard
              next={{ title: ghostWords(34), playLabel: 'Play', left: started ? '18 min left' : null, onPlay: nothing, ...(show ? null : { thumbnail: 'loading', onShuffle: nothing }) }}
              progress={{ done: 12, total: 31, verb: show ? 'played' : 'watched' }}
            />
          </View>
        )}
      >
        <Waiting>
          {show
            ? <EpisodeViewBar {...DEFAULT_VIEW} {...view as EpisodeView} sorts={SORTS} filters={FILTERS} defaultFilter="all" onSort={nothing} onFilter={nothing} shown={0} total={0} />
            : <EpisodeViewBar {...DEFAULT_VIDEO_VIEW} {...view as VideoView} sorts={VIDEO_SORTS} filters={VIDEO_FILTERS} defaultFilter="all" onSort={nothing} onFilter={nothing} hideWatched={{ on: (view as VideoView | undefined)?.hideWatched ?? false, onToggle: nothing }} shown={0} total={0} noun="videos" />}
        </Waiting>
        <Group>
          {[34, 26, 24, 40, 20, 30].map((n, i) => (show ? (
            <EpisodeRow key={i} first={i === 0} title={ghostWords(n)} date="Dec 22" status={null} pill={{ text: '14 min', share: null, played: false }} known={{ text: '86% known', color: '' }} download={null} disabled={false} selecting={false} picked={false} onOpen={nothing} onPlay={nothing} onPick={nothing} />
          ) : (
            <VideoRow key={i} video={{ id: '', title: ghostWords(n + 12), textId: null, preparing: false, watched: false }} byline={ghostWords(14)} length={null} selecting={false} selected={false} onPress={nothing} onLongPress={nothing} onMenu={nothing} />
          )))}
        </Group>
      </SheetSkeleton>
    </Screen>
  );
}
