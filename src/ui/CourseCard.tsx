import { useRouter } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, LayoutAnimation, View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import { courseSummary, courseTitle, unitPlace, wordsStudied } from '../tools/courseCard';
import { unitShare, unitTitle, type CourseProgress } from '../tools/courses';
import { levelsPassed, type UnitCheckRecord } from '../tools/unitCheck';
import { useUnitChecks } from '../tools/unitCheckStorage';
import type { UnitLead } from '../tools/unitStory';
import { CardStack } from './CardPile';
import { CourseLead } from './CourseLead';
import { Card, Icon, Meter, Tappable, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';
import { useReduceMotion } from './motion';
import { useCoursesOpen } from './coursesOpenStorage';

/**
 * Today's Courses card (src/tools/courses.ts): a header that opens and closes it, and under it a row for each language
 * course with the unit under way, how much of it has been met, and what is next in it or an earlier unit. It is a section because there is no limit
 * on how many courses are active. A tap on a row opens the course's own screen (CourseScreen.tsx) with the whole unit.
 * The words and grammar already come through Review in course order, so Today only says where each course stands.
 * Whether it is open is kept on the phone (coursesOpenStorage.ts) and read before Today draws. `courses` comes from
 * Today's one read of the collection (`useCoursesIn`).
 */
export function CourseCards({ courses }: { courses: CourseProgress[] }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const { open, toggle } = useCoursesOpen();
  const turn = useRef(new Animated.Value(open ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(turn, { toValue: open ? 1 : 0, duration: reduce ? 0 : 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [open, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!courses.length) return null;
  return (
    <Card style={{ gap: 0, padding: 0, overflow: 'hidden' }}>
      <Tappable
        onPress={() => { if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); toggle(); }}
        accessibilityRole="button"
        accessibilityLabel="Courses"
        accessibilityState={{ expanded: open }}
        scaleTo={1}
      >
        <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', paddingHorizontal: space.l, paddingVertical: space.m, minHeight: 44 }}>
          <Text style={{ ...type.headline, color: c.text, flex: 1 }}>Courses</Text>
          <Animated.View style={{ transform: [{ rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }] }}>
            <Icon name="chevron.down" size={13} color={c.textDim} />
          </Animated.View>
        </View>
      </Tappable>
      {open ? courses.map((p) => <CourseSummary key={p.language} course={p} />) : null}
    </Card>
  );
}

function CourseSummary({ course }: { course: CourseProgress }) {
  const c = useTheme();
  const router = useRouter();
  const name = LANGUAGES[course.language].name;
  const unit = course.current === undefined ? undefined : course.units[course.current];
  const lines = courseSummary(course, useUnitChecks());
  const title = courseTitle(course);
  const studied = unit ? wordsStudied(unit) : '';
  return (
    <Tappable onPress={() => router.push({ pathname: '/course', params: { language: course.language } })} accessibilityRole="button" accessibilityLabel={[`${name} course`, title, ...(unit ? [`${studied} words studied`] : []), ...lines].join('. ')} scaleTo={1}>
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', paddingHorizontal: space.l, paddingVertical: space.m, borderTopWidth: hairline, borderTopColor: c.border }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'baseline' }}>
            <Text style={{ ...type.body, color: c.text, flex: 1 }} numberOfLines={1}>
              <Text style={{ ...type.overline, color: c.textSecondary }}>{`${name}  `}</Text>
              {title}
            </Text>
            {unit ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{studied}</Text> : null}
          </View>
          {unit ? <Meter value={unitShare(unit)} color={c.accent} label={`${Math.round(unitShare(unit) * 100)}% of this unit started`} /> : null}
          {lines.map((l) => <Text key={l} style={{ ...type.footnote, color: c.textSecondary }}>{l}</Text>)}
        </View>
        <Icon name="chevron.right" size={13} color={c.textDim} />
      </View>
    </Tappable>
  );
}

/**
 * The card at the top of the course's own screen (CourseScreen.tsx): the unit `index` names, what it teaches you to do, and
 * what to do next (`lead`, CourseLead.tsx), or how much of it is started when there's nothing to lead with. The levels
 * whose checks have all passed go under it. With no unit (every one is started) it says so.
 */
export function CourseCard({ course, index, lead, records }: { course: CourseProgress; index: number | undefined; lead: UnitLead | undefined; records: readonly UnitCheckRecord[] }) {
  const unit = index === undefined ? undefined : course.units[index];
  const levels = index === course.current ? levelsPassed(course, records) : [];
  return <CardStack><CourseCardFace course={course} index={index} unit={unit} lead={lead} levels={levels} /></CardStack>;
}

function CourseCardFace({ course, index, unit, lead, levels }: { course: CourseProgress; index: number | undefined; unit: CourseProgress['units'][number] | undefined; lead: UnitLead | undefined; levels: readonly string[] }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{`${LANGUAGES[course.language].name} course`}</Text>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>{unit && index !== undefined ? unitTitle(course, index) : courseTitle(course)}</Text>
      {!unit || index === undefined ? null : lead ? <CourseLead course={course} unit={unit} lead={lead} /> : (
        <>
          <View style={{ gap: 2 }}>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>By the end you can</Text>
            <Text style={{ ...type.body, color: c.text }}>{unit.unit.goal}</Text>
          </View>
          <Meter value={unitShare(unit)} color={c.accent} label={`${Math.round(unitShare(unit) * 100)}% of this unit started`} style={{ marginTop: space.xs }} />
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{unitPlace(course, index)}</Text>
        </>
      )}
      {levels.length ? (
        <View style={{ gap: 2 }}>
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.goodInk }}>{`${levels[levels.length - 1]} done`}</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{"By Franki's unit checks, not an official test"}</Text>
        </View>
      ) : null}
    </View>
  );
}
