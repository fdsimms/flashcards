import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { Ghost, Real } from '../Ghost';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { OnPaper } from '../look';
import { backed, Backing, pileEdges } from '../shapes';
import { radius, space, type, useTheme } from '../theme';
import type { NewLessonKind } from './LessonNew';

/** A kind of lesson that can be made now: what goes in it, and about how long it runs when that's known. */
export interface NewLesson { kind: NewLessonKind; icon: SFSymbol; title: string; detail: string; minutes?: number; /** What goes in it is still being read: its card is there, with that part gray. */ loading?: boolean }

/** The cards under each one, and how far each sticks out. */
const UNDER = { layers: 2, step: 5 };
/** The least a card is wide, at the text's normal size. With less (large text, a small phone) the cards go one under another. */
const CARD_ROOM = 100;

/** Lessons' New lesson: a small pile of cards for each kind, side by side on the table. */
export function NewLessonCards({ lessons, onOpen }: { lessons: readonly NewLesson[]; onOpen: (kind: NewLessonKind) => void }) {
  const { width, fontScale } = useWindowDimensions();
  const each = (width - 2 * space.l - space.m * (lessons.length - 1)) / lessons.length;
  const stacked = lessons.length === 1 || each / fontScale < CARD_ROOM;
  return (
    <View style={{ flexDirection: stacked ? 'column' : 'row', gap: stacked ? space.m + UNDER.layers * UNDER.step : space.m, paddingBottom: UNDER.layers * UNDER.step }}>
      {lessons.map((l) => <LessonCard key={l.kind} lesson={l} wide={stacked} onPress={() => onOpen(l.kind)} />)}
    </View>
  );
}

function LessonCard({ lesson, wide, onPress }: { lesson: NewLesson; wide: boolean; onPress: () => void }) {
  const c = useTheme();
  const length = lesson.minutes === undefined ? null : `${lesson.minutes} min`;
  const face = <LessonFace lesson={lesson} wide={wide} length={length} />;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      disabled={lesson.loading}
      accessibilityRole="button"
      accessibilityLabel={[lesson.title, lesson.detail, length].filter(Boolean).join('. ')}
      style={{ flex: wide ? undefined : 1, ...backed(radius.xl, 1) }}
    >
      <Backing round={radius.xl} color={c.cards?.face} border={1} borderColor={c.cards?.edge} edges={pileEdges(c.cards, UNDER.layers, 0, UNDER.step)} />
      <OnPaper>{lesson.loading ? <Ghost quiet style={{ flex: wide ? undefined : 1 }}>{face}</Ghost> : face}</OnPaper>
    </Tappable>
  );
}

function LessonFace({ lesson, wide, length }: { lesson: NewLesson; wide: boolean; length: string | null }) {
  const c = useTheme();
  const icon = <Icon name={lesson.icon} size={22} color={c.text} />;
  const minutes = length ? <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{length}</Text> : null;
  const words = (
    <View style={{ flex: wide ? 1 : undefined, gap: 2 }}>
      <Real><Text style={{ ...type.headline, color: c.text }}>{lesson.title}</Text></Real>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{lesson.detail}</Text>
    </View>
  );
  if (wide) return <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, padding: space.l }}>{icon}{words}{minutes}</View>;
  return (
    <View style={{ flex: 1, justifyContent: 'space-between', gap: space.m, padding: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.xs }}>{icon}{minutes}</View>
      {words}
    </View>
  );
}
