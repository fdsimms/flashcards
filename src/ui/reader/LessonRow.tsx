import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import type { AudioLesson } from '../../reader/api';
import { lessonDate, lessonDetail, lessonLength } from '../../reader/lessons';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Icon, SymbolCard, Tappable, Text } from '../kit';
import { MIN_TAP, space, type, useTheme } from '../theme';

/** What the button at the end of a lesson's row does: download it, or delete one that failed. */
export interface LessonRowAction { icon: SFSymbol; label: string; /** It's on this iPhone: the mark is green. */ kept?: boolean; /** Under way: a spinner in place of the mark, not tappable. */ busy?: boolean; onPress: () => void }

/**
 * A lesson in Your lessons (a `Group`): a tap plays it, or says why it failed. The button is beside what plays the
 * lesson rather than inside it, so VoiceOver reaches both.
 */
export function LessonRow({ lesson, first, action, onPress, onLongPress }: {
  lesson: AudioLesson;
  first?: boolean;
  action: LessonRowAction;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const c = useTheme();
  const failed = lesson.state === 'failed';
  const date = failed ? '' : lessonDate(lesson);
  const detail = failed ? lessonDetail(lesson) : lessonLength(lesson);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingRight: space.s }}>
      <HoverPressable
        onPress={onPress}
        onLongPress={onLongPress}
        accessibilityRole="button"
        accessibilityLabel={[lesson.title, detail, date].filter(Boolean).join('. ')}
        accessibilityActions={onLongPress ? [{ name: 'more', label: 'More' }] : undefined}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'more') onLongPress?.(); }}
        style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 66, paddingVertical: space.s, paddingLeft: space.l, opacity: pressed ? 0.6 : 1 })}
      >
        <SymbolCard icon={failed ? 'exclamationmark.triangle' : 'play.fill'} color={failed ? c.danger : c.text} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...type.headline, color: c.text }}>{lesson.title}</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text>
        </View>
        {date ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{date}</Text> : null}
      </HoverPressable>
      <Tappable
        onPress={() => { haptic.tap(); action.onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={action.label}
        disabled={action.busy}
        accessibilityState={{ disabled: !!action.busy, busy: !!action.busy }}
        scaleTo={0.92}
        style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
      >
        {action.busy ? <ActivityIndicator size="small" color={c.textSecondary} /> : <Icon name={action.icon} size={20} color={action.kept ? c.goodInk : c.text} />}
      </Tappable>
      {first ? null : <Divider inset={space.l} />}
    </View>
  );
}
