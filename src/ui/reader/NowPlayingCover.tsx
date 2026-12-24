import React from 'react';
import { Image, useWindowDimensions, View } from 'react-native';
import { keyOf, type QueueItem } from '../../reader/audioQueue';
import { glossInfo } from '../../reader/languages';
import { Icon } from '../kit';
import { OnPaper } from '../look';
import { useTiltedCards } from '../tiltedCards';
import { hairline, pileEdges, radius, smooth, useTheme } from '../theme';
import { showColor } from './ArtworkGrid';
import { BookShape, CoverFace, useCoverColor } from './Cover';

/** How wide it is, and the most of the window's height that may be, so Play is in view on a small phone. */
const WIDTH = 220;
const OF_WINDOW = 0.27;
/** A book is this much taller than it's wide. */
const BOOK_TALL = 1.2;
/** How far each card under a lesson's shows past the one on it. */
const PILE_STEP = 5;
const TITLE_SIZES = [30, 26, 22, 18, 15] as const;

/** What's playing, lying on Now Playing's table: a text as its book, with its title on it, an episode as its show's artwork, a lesson as a card. */
export function NowPlayingCover({ item }: { item: QueueItem }) {
  const c = useTheme();
  const tilted = useTiltedCards();
  const { height: windowHeight } = useWindowDimensions();
  const story = item.kind === 'text' ? item.series : undefined;
  // A series' own color on the shelf, a text's otherwise.
  const color = useCoverColor(story?.storyId ? `story:${story.storyId}` : item.kind === 'text' ? item.textId : item.kind === 'episode' ? showColor(item.feed) : keyOf(item));
  const width = Math.round(Math.min(WIDTH, windowHeight * OF_WINDOW));
  if (item.kind === 'text') {
    return (
      <BookShape color={color} size="large" style={{ width, minHeight: Math.round(width * BOOK_TALL), ...(tilted ? { transform: [{ rotate: '-2deg' }] } : null) }}>
        <CoverFace width={width} sizes={TITLE_SIZES} kind={story ? `Episode ${story.episode}` : glossInfo(item.language).name} title={item.title} meta={story?.name} />
      </BookShape>
    );
  }
  const box = { width, height: width, borderRadius: radius.xl, ...smooth, alignItems: 'center', justifyContent: 'center' } as const;
  if (item.kind === 'episode') {
    return (
      <View style={{ ...box, backgroundColor: color, borderWidth: hairline, borderColor: c.cards?.edge, overflow: 'hidden' }}>
        {item.artwork ? <Image source={{ uri: item.artwork }} accessibilityIgnoresInvertColors style={{ width, height: width }} /> : <Icon name="mic.fill" size={Math.round(width / 3)} color={c.onRating} />}
      </View>
    );
  }
  return (
    <View style={{ ...box, backgroundColor: c.cards?.face, borderWidth: 1, borderColor: c.cards?.edge, ...(c.cards ? pileEdges(c.cards, 2, 0, PILE_STEP) : null), marginBottom: 2 * PILE_STEP }}>
      <OnPaper><LessonMark size={Math.round(width / 3)} /></OnPaper>
    </View>
  );
}

function LessonMark({ size }: { size: number }) {
  return <Icon name="waveform" size={size} color={useTheme().text} />;
}
