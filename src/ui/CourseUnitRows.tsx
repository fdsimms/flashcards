import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { LayoutAnimation, View } from 'react-native';
import { hasThai, thaiRoomOver } from '../core/script';
import { checkCourseRow, grammarRow, grammarRows, wordsRow, wordsToAdd, type CourseRow, type RowFill } from '../tools/courseCard';
import type { CourseProgress } from '../tools/courses';
import { pageOpens, pageRoute } from '../tools/grammarBook/book';
import { checkLines, checkRow, type UnitCheckRecord } from '../tools/unitCheck';
import { coverOf, type StoryNow } from '../tools/unitStory';
import { useApp } from './AppContext';
import { CoursePractice } from './CoursePractice';
import { Icon, Tappable, Text } from './kit';
import { useReduceMotion } from './motion';
import { hairline, space, type, useTheme } from './theme';
import { markDeckTap } from './useAnswerTiming';
import { useOpenOnce } from './useOpenOnce';
import type { useUnitLessons } from './useUnitLessons';

/**
 * A unit's parts, on the sheet under its card: its words, its grammar and sentence frames folded into one row, its check
 * (src/tools/unitCheck.ts), and the Practice tools that fit it (CoursePractice.tsx). The progress is read from the
 * collection every time, never kept.
 */
export function CourseUnitRows({ course, index, records, story, lesson }: {
  course: CourseProgress;
  /** The unit it shows; undefined once every unit is started. */
  index: number | undefined;
  records: readonly UnitCheckRecord[];
  story: StoryNow;
  lesson: ReturnType<typeof useUnitLessons>;
}) {
  const c = useTheme();
  const router = useRouter();
  const reduce = useReduceMotion();
  const { reader } = useApp();
  const study = useOpenOnce(() => { markDeckTap(); router.push({ pathname: '/review', params: { deck: course.deck } }); });
  const [open, setOpen] = useState(false);
  const unit = index === undefined ? undefined : course.units[index];
  if (!unit || index === undefined) return null;
  // Suggested words offers the course's words from the first unit not done, so a done unit's or a later one's can't be added there.
  const ahead = course.current !== undefined && index > course.current;
  const toAdd = !unit.done && !ahead ? wordsToAdd(unit) : 0;
  const check = checkRow(course, index, records);
  const grammar = grammarRow(unit);
  const toggle = () => { if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); setOpen(!open); };

  /**
   * What a row does. The trailing icon says where it goes: a chevron to the right opens a page, one up or down folds the
   * row's own list, a play button starts a Review session. A grammar row opens its page and has its own play button for
   * Review; a words or sentence row starts Review itself. A row whose card is waiting for its turn does nothing yet.
   */
  const act = (row: CourseRow): RowAction => {
    if (row.locked) return { icon: 'none' };
    switch (row.kind) {
      case 'check':
        if (!check.open || check.done) return { icon: 'none' };
        return { icon: 'chevron', onPress: () => router.push({ pathname: '/unit-check', params: { language: course.language, unit: unit.unit.id } }) };
      case 'words':
        if (ahead && !unit.started) return { icon: 'none' };
        if (toAdd && reader.api) return { icon: 'chevron', onPress: () => router.push({ pathname: '/read-new-words', params: { deck: course.deck, language: course.language, perDay: '1', first: String(Math.min(toAdd, 10)), unit: unit.unit.id } }) };
        return { icon: 'play', onPress: study };
      case 'grammar':
        return { icon: 'fold', onPress: toggle, play: row.done || row.missing ? undefined : study };
      default: {
        if (row.missing) return { icon: 'chevron', onPress: () => router.push({ pathname: '/skill-cards', params: { deck: course.deck } }) };
        if (row.kind === 'frame') return row.done ? { icon: 'none' } : { icon: 'play', onPress: study };
        const page = pageOpens(row.id, !!reader.api) ? () => router.push(pageRoute(row.id)) : undefined;
        return { icon: page ? 'chevron' : 'none', onPress: page, play: row.done ? undefined : study };
      }
    }
  };

  const view = (row: CourseRow, first = false, inside = false) => {
    const { icon, onPress, play } = act(row);
    // A title with Thai gets a taller first line (kit's Text), so the circle is centered on that line, not on the plain one.
    const titleLine: { lineHeight: number; paddingTop?: number } = (hasThai(row.title) ? thaiRoomOver(type.body) : null) ?? type.body;
    const body = (
      <View style={{ flex: 1, flexDirection: 'row', gap: space.m, alignItems: 'center', paddingVertical: space.s }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
          <View style={{ height: titleLine.lineHeight, marginTop: titleLine.paddingTop ?? 0, justifyContent: 'center' }}>
            <FillCircle fill={row.fill} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ ...type.body, color: c.text }}>{row.title}</Text>
            {row.lines.map((l) => <Text key={l} style={{ ...type.footnote, color: c.textSecondary }}>{l}</Text>)}
          </View>
        </View>
        {icon === 'chevron' ? <Icon name="chevron.right" size={13} color={c.textDim} /> : null}
        {icon === 'fold' ? <Icon name={open ? 'chevron.up' : 'chevron.down'} size={13} color={c.textDim} /> : null}
        {icon === 'play' ? <Icon name="play.circle.fill" size={24} color={c.accent} /> : null}
      </View>
    );
    const label = [row.title, ...row.lines].join('. ');
    return (
      <View key={row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border, opacity: row.locked ? 0.45 : 1, ...(inside ? { marginLeft: 20 + space.m } : {}) }}>
        {onPress ? (
          <Tappable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={icon === 'play' ? `${label}. Start reviewing` : label}
            accessibilityState={icon === 'fold' ? { expanded: open } : undefined}
            scaleTo={icon === 'fold' ? 1 : undefined}
            style={{ flex: 1 }}
          >
            {body}
          </Tappable>
        ) : <View accessible accessibilityLabel={label} accessibilityState={{ disabled: row.locked }} style={{ flex: 1 }}>{body}</View>}
        {play ? (
          <Tappable onPress={play} hitSlop={space.s} accessibilityRole="button" accessibilityLabel={`Practice ${row.title} in Review`}>
            <Icon name="play.circle.fill" size={24} color={c.accent} />
          </Tappable>
        ) : null}
      </View>
    );
  };

  return (
    <View>
      {view(wordsRow(unit, toAdd), true)}
      {grammar ? view(grammar) : null}
      {!grammar || open ? grammarRows(unit).map((row) => view(row, false, !!grammar)) : null}
      {view(checkCourseRow(checkLines(course, index, records, coverOf(course, index, records, story)), check.done))}
      <CoursePractice language={course.language} unit={unit} reader={!!reader.api} lesson={lesson} />
    </View>
  );
}

/** A row's leading circle: empty, partway or done. */
export function FillCircle({ fill }: { fill: RowFill }) {
  const c = useTheme();
  return (
    <Icon
      name={fill === 'full' ? 'checkmark.circle.fill' : fill === 'partial' ? 'circle.lefthalf.filled' : 'circle'}
      size={20}
      color={fill === 'full' ? c.goodInk : fill === 'partial' ? c.accent : c.controlEdge}
    />
  );
}

/** What a course row does when tapped, and the icon that says so: a chevron opens a page, a fold shows the row's own list under it, a play button starts Review, none is nothing to tap. `play` is a second, separate button that starts Review on a row that opens something else. */
interface RowAction {
  icon: 'chevron' | 'fold' | 'play' | 'none';
  onPress?: () => void;
  play?: () => void;
}
