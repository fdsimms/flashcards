import React, { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { Api, GlossLanguage, Shelf } from '../../reader/api';
import { seasonName, waitingLine } from '../../reader/browse';
import { SAVED_LABEL, type SavedState } from '../../reader/downloads';
import { spokenLanguage } from '../../reader/languages';
import { textSteps } from '../../reader/making';
import { cardDetail } from '../../reader/shelf';
import { storyName } from '../../reader/stories';
import { saidAs } from '../../reader/wordAudio';
import { CardStack } from '../CardPile';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Button, Help, Text } from '../kit';
import { OnPaper } from '../look';
import { MakingSteps } from '../MakingCard';
import { footerGap, space, type, useTheme } from '../theme';
import { useTiltedCards } from '../tiltedCards';
import { BookShape, CoverFace, useCoverColor } from './Cover';
import { GlossPopover, type Tapped } from './GlossPopover';
import { PracticeWordRow } from './PracticeWordPill';

const BOOK = { width: 166, height: 240 };
/** The episode's title on the book, larger than on the shelf's. */
const TITLE_SIZES = [24, 20, 17, 15] as const;
/** What's around and between the book and what's beside it, across the screen. */
const AROUND = { left: space.xl, between: space.l + space.xs, right: space.l + space.xs };
/** The least room beside the book, at the text's normal size. With less (large text, a phone with Display Zoom on), it goes under the book. */
const SIDE_ROOM = 125;

/**
 * The top of the Read tab, on the table: the pinned series' next episode as a book, with the series' name, the
 * episode's practice words (tap one for its meaning), and what plays it. With no series running, a way to start one.
 */
export function ReadStoryTop({ api, shelf, saved, onPlayWord, onOpen, onStory, onNew, offline }: {
  api: Api;
  shelf: Shelf;
  saved: SavedState | null;
  onPlayWord: (word: string, language: GlossLanguage, say?: string) => void;
  onOpen: (textId: number) => void;
  onStory: (storyId: number) => void;
  onNew: () => void;
  offline: boolean;
}) {
  const c = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = (width - BOOK.width - AROUND.left - AROUND.between - AROUND.right) / fontScale < SIDE_ROOM;
  const tilted = useTiltedCards();
  // A practice word's popover: its meaning, as in the reader.
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const story = shelf.story;
  const color = useCoverColor(`story:${story?.id ?? 0}`);
  if (!story) {
    if (offline) return null;
    return (
      <View style={{ paddingHorizontal: space.l, paddingBottom: space.l }}>
        <CardStack><StartSeries onNew={onNew} /></CardStack>
      </View>
    );
  }
  const next = story.next;
  const name = storyName(story);
  const season = seasonName(story);
  const face = next
    ? { kind: `Episode ${next.episode}`, title: next.title, subtitle: next.title_english, length: cardDetail(next).length }
    : { kind: season, title: name };
  return (
    <View style={{ flexDirection: stacked ? 'column' : 'row', gap: AROUND.between, paddingLeft: AROUND.left, paddingRight: AROUND.right, paddingTop: space.m, paddingBottom: space.xl }}>
      <HoverPressable hover="lift"
        // Offline, a series' page can't be opened, so with no episode the book is only a picture.
        disabled={!next && offline}
        onPress={() => { haptic.tap(); if (next) onOpen(next.id); else onStory(story.id); }}
        accessibilityRole="button"
        accessibilityLabel={[face.kind, face.title, face.subtitle, face.length, saved ? SAVED_LABEL[saved] : null].filter(Boolean).join('. ')}
        style={({ pressed }) => ({ width: BOOK.width, opacity: pressed ? 0.85 : 1 })}
      >
        <BookShape color={color} style={{ minHeight: BOOK.height, ...(tilted ? { transform: [{ rotate: '-2deg' }] } : null) }}>
          <CoverFace width={BOOK.width} sizes={TITLE_SIZES} {...face} saved={saved} />
        </BookShape>
      </HoverPressable>
      <View style={{ flex: stacked ? undefined : 1, justifyContent: 'space-between', gap: space.l }}>
        <View style={{ gap: space.xs }}>
          {next ? (
            <>
              <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{season}</Text>
              <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{name}</Text>
              {next.stretch.length > 0 ? (
                <PracticeWordRow words={next.stretch} practice={next.practice} tapped={tapped?.word ?? null} onTap={(word, x, y) => setTapped({ word, x, y })} />
              ) : null}
            </>
          ) : story.writing ? (
            <>
              <Text style={{ ...type.headline, color: c.text }}>{waitingLine(story)}</Text>
              <MakingSteps steps={textSteps(story.stage)} />
            </>
          ) : <Text style={{ ...type.subhead, color: c.text }}>{waitingLine(story)}</Text>}
        </View>
        <View style={{ gap: footerGap(c) }}>
          {next ? <Button label="Play" accessibilityLabel={`Play episode ${next.episode}`} onPress={() => onOpen(next.id)} /> : null}
          {offline ? null : <Button label={next ? 'Episodes' : 'Open series'} variant="secondary" onPress={() => onStory(story.id)} />}
        </View>
      </View>
      <OnPaper>
        <GlossPopover
          tapped={tapped}
          language={spokenLanguage(shelf.language)}
          wordLanguage={shelf.language}
          meaningLookup={(word) => api.wordMeaning(shelf.language, word.text)}
          grammar={null}
          api={api}
          grammarChosen={{}}
          onGrammarChosen={() => undefined}
          flagged={false}
          onToggleFlag={null}
          onPlay={() => { if (tapped) onPlayWord(tapped.word.text, shelf.language, saidAs(shelf.language, tapped.word.text, tapped.word.translit)); }}
          onAddToDeck={null}
          onClose={() => setTapped(null)}
        />
      </OnPaper>
    </View>
  );
}

function StartSeries({ onNew }: { onNew: () => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.m }}>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>Start a series</Text>
      <Help>A story told in episodes. Each one picks up where the last ended, with the same people and places, and is written from the words in your deck.</Help>
      <Button label="Start a series" onPress={onNew} />
    </View>
  );
}
