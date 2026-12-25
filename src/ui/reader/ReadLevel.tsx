import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { failureText } from '../../core/failure';
import { ApiError, type Api, type GlossLanguage, type Level } from '../../reader/api';
import { glossInfo, spokenLanguage } from '../../reader/languages';
import { bandLabel, bandShare, CHART_DAYS, chartPoints, levelSummary, speechPercent } from '../../reader/level';
import { courseTitle, unitPlace } from '../../tools/courseCard';
import { pointsSettled, type CourseProgress } from '../../tools/courses';
import { levelsPassed } from '../../tools/unitCheck';
import { useUnitChecks } from '../../tools/unitCheckStorage';
import { Faded, Form, Unread, useUnread } from '../Ghost';
import { Card, ErrorNote, Help, Meter, Screen, Section, SECTION_GAP, Tappable, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { useApp } from '../AppContext';
import { useCoursesIn } from '../useCourses';
import { useCollection } from '../useCrams';
import { haptic } from '../haptics';
import { LevelAbility } from './LevelAbility';
import { radius, space, type, useTheme } from '../theme';

/** What the page is drawn from while it loads: only its shape shows. */
const SAMPLE_LEVEL: Level = {
  top: 2000, known_top: 640, speech: 0.72, studied: 800,
  // The server's own bands (its level.py).
  bands: [{ start: 1, end: 500, known: 410 }, { start: 501, end: 1000, known: 180 }, { start: 1001, end: 2000, known: 50 }, { start: 2001, end: 5000, known: 60 }, { start: 5001, end: 10000, known: 20 }],
  history: [[1, 480], [2, 540], [3, 560], [4, 640]].map(([month, known_top]) => ({ day: `2026-0${month}-01`, known_top, speech: null })),
};

const count = (n: number) => n.toLocaleString('en-US');

/** Loads the language's level; null while loading, `none` for a language or deck with no level to show. */
function useLevel(api: Api, language: GlossLanguage) {
  const [level, setLevel] = useState<Level | 'none' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError(null);
    try {
      setLevel(await api.level(language));
    } catch (e) {
      // Toki Pona has no list of common words, and a deck not read yet has nothing to count.
      if (e instanceof ApiError && (e.status === 404 || e.status === 409)) setLevel('none');
      else setError(failureText(e, { what: "Couldn't load your level.", next: 'Try again.' }));
    }
  }, [api, language]);
  useEffect(() => { void load(); }, [load]);
  return { level, error, load };
}

/**
 * The card at the top of a language's Read & Listen settings (docs/read-and-listen/architecture.md,
 * "Your level"): how many of the most common words are studied, the share of speech, the change.
 * Shows nothing for a language with no level (Toki Pona) or while it can't load.
 */
export function LevelCard({ api, language, onOpen }: { api: Api; language: GlossLanguage; onOpen: () => void }) {
  const c = useTheme();
  const { level: read, error } = useLevel(api, language);
  // Toki Pona never has one, so there's no waiting for it.
  if (read === 'none' || error || !spokenLanguage(language)) return null;
  const level = read ?? SAMPLE_LEVEL;
  const summary = levelSummary(level);
  const card = (
    <Tappable onPress={() => { haptic.select(); onOpen(); }} accessibilityRole="button" accessibilityHint="Opens your level" scaleTo={0.99}>
      <Card style={{ gap: space.xs }}>
        <Text style={{ ...type.overline, color: c.textTertiary }}>Where you are</Text>
        <Unread>
          <Text style={{ ...type.body, color: c.text }}>
            <Text style={{ fontWeight: '700' }}>{count(level.known_top)}</Text>
            {` of the ${count(level.top)} most common words`}
          </Text>
          {summary ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{summary}</Text> : null}
        </Unread>
        <Text style={{ ...type.callout, fontWeight: '600', color: c.accentInk }}>See your level</Text>
      </Card>
    </Tappable>
  );
  return read ? card : <Form loading gap={0}>{card}</Form>;
}

/** Your level, in full: what the learner can do (LevelAbility.tsx), then the course, the bands of common words, the share of everyday speech, and the trend. */
export function ReadLevel({ api, language }: { api: Api; language: GlossLanguage }) {
  const { level, error, load } = useLevel(api, language);
  const name = glossInfo(language).name;
  const { repo } = useApp();
  const collection = useCollection(repo);
  const course = useCoursesIn(collection)?.find((p) => p.language === language);
  return (
    <Screen title="Your level">
      <SheetScroll gap={SECTION_GAP}>
        <LevelAbility api={api} language={language} collection={collection} course={course} />
        {error ? <ErrorNote message={error} onRetry={() => load()} /> : null}
        {level === 'none' ? <Help>{`There's nothing to count yet. Your level shows once your ${name} deck has been read, after its next sync.`}</Help> : null}
        <CourseLevel course={course} />
        {level && level !== 'none' ? <CommonWordsLevel level={level} language={language} /> : null}
        {!level && !error ? <Form loading gap={SECTION_GAP}><CommonWordsLevel level={SAMPLE_LEVEL} language={language} /></Form> : null}
      </SheetScroll>
    </Screen>
  );
}

/** The common words studied, the share of speech they cover, and the last weeks. */
function CommonWordsLevel({ level, language }: { level: Level; language: GlossLanguage }) {
  const c = useTheme();
  const name = glossInfo(language).name;
  return (
    <>
      <Section title="Common words" footer={<Help>{language === 'ja'
        ? "Counts the words you are studying (cards seen at least once) and the ones learned in WaniKani. Common words you've chosen to treat as known aren't included."
        : "Counts the words you are studying (cards seen at least once). Common words you've chosen to treat as known aren't included."}</Help>}
      >
        <View style={{ gap: space.s }}>
          <Unread><Text style={{ ...type.largeTitle, color: c.text, fontVariant: ['tabular-nums'] }}>{count(level.known_top)}</Text></Unread>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{`of the ${count(level.top)} most common ${name} words are in your deck and studied`}</Text>
          <View style={{ gap: space.s, marginTop: space.xs }}>
            {level.bands.map((b) => <BandRow key={b.start} band={b} />)}
          </View>
        </View>
      </Section>
      {speechPercent(level) != null ? <SpeechCard percent={speechPercent(level)!} measured={language === 'th' ? 'Based on film and TV subtitles' : 'Based on subtitles, websites and books'} /> : null}
      <Section title={`Last ${CHART_DAYS / 7} weeks`}>
        <View style={{ gap: space.m }}><Trend level={level} /></View>
      </Section>
    </>
  );
}

function BandRow({ band }: { band: Level['bands'][number] }) {
  const c = useTheme();
  const share = bandShare(band);
  return (
    <View accessible accessibilityLabel={`${bandLabel(band)}: ${count(band.known)} known`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <Text style={{ ...type.footnote, color: c.text, width: 92 }}>{bandLabel(band)}</Text>
      <Meter value={share} color={c.accent} style={{ flex: 1 }} />
      <Unread><Text style={{ ...type.footnote, color: c.textSecondary, width: 48, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{count(band.known)}</Text></Unread>
    </View>
  );
}

/** The share of everyday speech, on a bar marked at 90% and 98%. */
function SpeechCard({ percent, measured }: { percent: number; /** Where the frequencies come from. */ measured: string }) {
  const c = useTheme();
  const unread = useUnread();
  const ticks = [90, 98];
  return (
    <Section title="Everyday speech" footer={<Help>{`${measured}, word by word. At about 90%, most learners follow the gist of a conversation; at about 98%, a text reads without a dictionary.`}</Help>}>
      <View style={{ gap: space.s }}>
        <Unread>
          <Text style={{ ...type.body, color: c.text }}>
            <Text style={{ fontWeight: '700' }}>{`${percent}%`}</Text>
            {' of the words in it are ones you know'}
          </Text>
        </Unread>
        <View accessible accessibilityLabel={`${percent} percent`}>
          <View style={{ height: 10, borderRadius: radius.pill, backgroundColor: c.fill }}>
            <View style={{ width: `${unread ? 0 : percent}%`, height: 10, borderRadius: radius.pill, backgroundColor: c.good }} />
            {ticks.map((t) => <View key={t} style={{ position: 'absolute', left: `${t}%`, top: -3, bottom: -3, width: 2, backgroundColor: c.textTertiary }} />)}
          </View>
          <View style={{ height: 16 }}>
            {ticks.map((t) => <Text key={t} style={{ ...type.caption, color: c.textTertiary, position: 'absolute', left: `${t}%`, transform: [{ translateX: -8 }] }}>{t}</Text>)}
          </View>
        </View>
      </View>
    </Section>
  );
}

const W = 300;
const H = 90;
const PAD = { left: 4, right: 40, top: 14, bottom: 14 };

/** The headline figure over the last twelve weeks, one point a day the figure was kept. */
function Trend({ level }: { level: Level }) {
  const c = useTheme();
  const unread = useUnread();
  const points = chartPoints(level.history);
  if (points.length < 2) {
    return <Help>Not enough data for a chart yet. Check back tomorrow.</Help>;
  }
  const values = points.map((p) => p.known);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const x = (daysAgo: number) => PAD.left + ((CHART_DAYS - daysAgo) / CHART_DAYS) * (W - PAD.left - PAD.right);
  const y = (v: number) => (hi === lo ? H / 2 : PAD.top + (1 - (v - lo) / (hi - lo)) * (H - PAD.top - PAD.bottom));
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.daysAgo).toFixed(1)} ${y(p.known).toFixed(1)}`).join(' ');
  const first = points[0];
  const last = points[points.length - 1];
  const area = `${line} L${x(last.daysAgo).toFixed(1)} ${H - PAD.bottom} L${x(first.daysAgo).toFixed(1)} ${H - PAD.bottom} Z`;
  if (unread) {
    return (
      <Unread>
        <Faded>
          <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}><Path d={area} fill={c.ghost} /></Svg>
        </Faded>
      </Unread>
    );
  }
  return (
    <View accessible accessibilityLabel={`From ${count(first.known)} to ${count(last.known)} of the most common words`}>
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`}>
        <Line x1={PAD.left} x2={W - PAD.right} y1={H - PAD.bottom} y2={H - PAD.bottom} stroke={c.border} strokeWidth={1} />
        <Path d={area} fill={c.accentFill} />
        <Path d={line} fill="none" stroke={c.accent} strokeWidth={2} />
        <Circle cx={x(last.daysAgo)} cy={y(last.known)} r={3.5} fill={c.accent} />
        <SvgText x={x(last.daysAgo) + 6} y={y(last.known) + 4} fill={c.text} fontSize={11} fontWeight="600">{count(last.known)}</SvgText>
        {lo !== hi ? <SvgText x={W - PAD.right + 6} y={H - PAD.bottom + 4} fill={c.textTertiary} fontSize={10}>{count(lo)}</SvgText> : null}
      </Svg>
    </View>
  );
}

/**
 * Where the learner is in the language's course (src/tools/courses.ts), when it has one: the unit, the grammar points
 * settled in Review, and the levels whose unit checks have all passed (src/tools/unitCheck.ts), as Franki's check.
 */
function CourseLevel({ course }: { course: CourseProgress | undefined }) {
  const c = useTheme();
  const records = useUnitChecks();
  if (!course) return null;
  const points = pointsSettled(course);
  const levels = levelsPassed(course, records);
  return (
    <Section title="Course" footer={levels.length ? <Help>{"A level is done once every unit of it has passed its unit check. It's Franki's check, not an official test."}</Help> : undefined}>
      <View style={{ gap: space.s }}>
        <Text style={{ ...type.headline, color: c.text }}>{courseTitle(course)}</Text>
        {course.current === undefined ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>{unitPlace(course, course.current)}</Text>}
        <Text style={{ ...type.body, color: c.text }}>{`Grammar points settled: ${points.settled} of ${points.of}`}</Text>
        {levels.length ? <Text style={{ ...type.body, fontWeight: '600', color: c.goodInk }}>{`${levels[levels.length - 1]} done`}</Text> : null}
      </View>
    </Section>
  );
}
