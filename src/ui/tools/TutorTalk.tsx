import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { CountWord } from '../../reader/picture/counted';
import { fitPad } from '../../reader/picture/fit';
import { pageNow, PARTS, standingOf, tutorMood, type Tutoring } from '../../reader/picture/lesson';
import { BANDS, EDGE, PAD_HEIGHT, PAD_TOP } from '../../reader/picture/pad';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { space, type, useTheme } from '../theme';
import type { PlaySound } from '../useSoundingButton';
import { PadView } from './PadView';
import type { TutorHelp } from './TutorHelp';

/** Over the lines of a lesson, where it stays while they scroll: how far it has got, then the tutor with the notepad between you. */
export function TutorTalk({ chat, tutoring, tutor, keyboard, busy, onWord }: { chat: Chat; tutoring: Tutoring; tutor: TutorHelp; keyboard: number; busy: boolean; onWord: (word: CountWord) => ReturnType<PlaySound> }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { only, wide } = fitPad({ width, height, textScale: fontScale, keyboard });
  const { page, mood, part } = useMemo(() => {
    const lines = { lines: chat.lines };
    return { page: pageNow(lines, tutoring, tutor.peeked), mood: tutorMood(lines), part: standingOf(lines, tutoring).part };
  }, [chat.lines, tutoring, tutor.peeked]);
  return (
    <View style={{ borderBottomWidth: 2, borderColor: c.cards?.edge ?? c.border }}>
      {only ? null : <LessonParts part={part} />}
      <View>
        {/* The room goes on to the edges of a page wider than the picture. */}
        <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          {only ? null : <View style={{ flex: EDGE.top, backgroundColor: BANDS.wall }} />}
          <View style={{ flex: EDGE.top + EDGE.deep - (only ? PAD_TOP : EDGE.top), backgroundColor: BANDS.edge }} />
          <View style={{ flex: PAD_HEIGHT - EDGE.top - EDGE.deep, backgroundColor: BANDS.table }} />
        </View>
        <PadView page={page} mood={mood} only={only} label onWord={busy ? undefined : onWord} onWhy={busy ? undefined : tutor.why} style={{ width: wide, maxWidth: '100%', alignSelf: 'center' }} />
      </View>
    </View>
  );
}

function LessonParts({ part }: { part: number }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={`${PARTS[part]}. Part ${part + 1} of ${PARTS.length} of the lesson.`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.s }}>
      <View style={{ flex: 1, flexDirection: 'row', gap: space.xs }}>
        {PARTS.map((p, i) => <View key={p} style={{ flex: i === part ? 2 : 1, height: 5, borderRadius: 3, backgroundColor: i <= part ? c.accent : c.fill }} />)}
      </View>
      <Text style={{ ...type.footnote, fontWeight: '700', color: c.text }}>{PARTS[part]}</Text>
    </View>
  );
}
