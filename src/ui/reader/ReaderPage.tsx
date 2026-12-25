import React from 'react';
import { ScrollView, View } from 'react-native';
import type { TextStage } from '../../reader/api';
import { textSteps } from '../../reader/making';
import { ErrorNote } from '../kit';
import { OnPaper } from '../look';
import { MakingCard } from '../MakingCard';
import { hairline, radius, readable, smooth, space, useTheme } from '../theme';
import type { useHeaderInset } from '../useHeaderInset';

/**
 * The page a text is read on: paper as wide as the screen, from under the header down to the player's controls on the
 * table. The text scrolls inside it, so its scroll view takes no header inset of its own. `dock` is the width the word
 * panel takes at the right on a wide window. `header` is the screen's own `useHeaderInset`, measured once: the page an
 * opening text is drawn on and the one its lines are on are two, and the second is then there at once.
 */
export function ReaderPage({ header, dock = 0, children }: { header: ReturnType<typeof useHeaderInset>; dock?: number; children: React.ReactNode }) {
  const { cards } = useTheme();
  return (
    <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top + space.s, paddingRight: dock }}>
      {/* As wide as the screen and a hair more, so its edge shows along the top and bottom only; the table shows between it and the word panel. */}
      <View style={{ flex: 1, marginLeft: -hairline, marginRight: dock ? space.m : -hairline, borderRadius: radius.card, ...smooth, borderWidth: hairline, borderColor: cards?.edge, backgroundColor: cards?.face, overflow: 'hidden' }}>
        <OnPaper>{children}</OnPaper>
      </View>
    </View>
  );
}

/** The reader while the server writes a new text, or why there is none to show. */
export function ReaderOpening({ error, onRetry, title, stage }: {
  error: string | null;
  onRetry: () => void;
  /** What's being written, by its topic. */
  title: string;
  stage: TextStage | undefined;
}) {
  return (
    // Centered in the whole screen frame, which runs under the native header. The automatic inset
    // would add the header's height on top of that centering and push the spinner below the middle.
    <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={{ ...readable, flexGrow: 1, justifyContent: 'center' }}>
      {error ? (
        <View style={{ padding: space.l }}><ErrorNote message={error} onRetry={onRetry} /></View>
      ) : (
        <View style={{ padding: space.l }}><MakingCard title={title} steps={textSteps(stage)} /></View>
      )}
    </ScrollView>
  );
}
