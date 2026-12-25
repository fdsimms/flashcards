import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Circle, Line, Text as SvgText } from 'react-native-svg';
import type { Card as DeckCard, Note } from '../../core/types';
import { shiftWeek, studyWeekStart } from '../../core/week';
import { wordsKnown, type LanguageWords } from '../../core/wordsKnown';
import { dayText, earHeadline, earRows, speedSummary, speedText, speedTop, type EarWeek, type Speed } from '../../reader/ability';
import type { Ability, Api, GlossLanguage, Language } from '../../reader/api';
import { spokenLanguage } from '../../reader/languages';
import type { CourseProgress } from '../../tools/courses';
import { canDo } from '../../tools/unitCheck';
import { useUnitChecks } from '../../tools/unitCheckStorage';
import { useApp } from '../AppContext';
import { Form, Unread, useUnread } from '../Ghost';
import { haptic } from '../haptics';
import { Help, Icon, Meter, Section, SECTION_GAP, Text } from '../kit';
import { Swatch } from '../StatsPieces';
import { space, type, useTheme, radius } from '../theme';
import { useDayStartsAt } from '../useDayStartsAt';
import { Headline } from './LevelHeadline';
import { SpeakingSection } from './LevelSpeaking';

interface Collection { notes: Note[]; cards: DeckCard[] }

/** What the page is drawn from while it's asked for: only its shape shows. */
const SAMPLE_ABILITY: Ability = {
  speeds: [14, 18, 15, 22, 19, 24, 21, 26].map((words_a_minute, i) => ({ day: `2026-01-1${i}`, words_a_minute })),
  by_ear: [3, 2, 1, 0].map((weeks_ago) => ({ weeks_ago, right: 4, asked: 5 })),
};

/**
 * The top of Your level: what the learner can do with the language, ahead of how many words they know. The
 * course's goals checked off by its unit checks, how fast they read and speak, how much they understand by ear, and the
 * words that have settled. A part with nothing behind it isn't shown (no course, an older server), except where
 * a line says how to fill it. It reports only: nothing here rates a card or steers a text. `collection` and
 * `course` come from the page's one read of the cards.
 */
export function LevelAbility({ api, language, collection, course }: { api: Api; language: GlossLanguage; collection: Collection; course: CourseProgress | undefined }) {
  const { repo } = useApp();
  const hour = useDayStartsAt(repo);
  const week = useMemo(() => studyWeekStart(new Date(), hour), [hour]);
  const [ability, setAbility] = useState<Ability | 'none'>();
  useEffect(() => {
    let live = true;
    setAbility(undefined);
    // Without it (offline, or a server from before it) the page's other parts still stand.
    api.ability(language, week).then((a) => { if (live) setAbility(a); }, () => { if (live) setAbility('none'); });
    return () => { live = false; };
  }, [api, language, week]);
  const spoken = spokenLanguage(language);
  const shown = ability ?? SAMPLE_ABILITY;
  return (
    <>
      <CanDoSection course={course} />
      {shown === 'none' ? null : <Form loading={!ability} gap={SECTION_GAP}><SpeedSection speeds={shown.speeds} /></Form>}
      {spoken ? <SpeakingSection language={spoken} /> : null}
      {shown !== 'none' && spoken ? <Form loading={!ability} gap={SECTION_GAP}><EarSection weeks={shown.by_ear} mondayOf={(ago) => shiftWeek(week, -ago, hour)} /></Form> : null}
      {spoken ? <SettledSection language={spoken} collection={collection} /> : null}
    </>
  );
}

/** The course's goals: the ones whose unit check is passed, then the unit under way. */
function CanDoSection({ course }: { course: CourseProgress | undefined }) {
  const c = useTheme();
  const goals = canDo(course, useUnitChecks());
  if (!goals.length) return null;
  return (
    <Section title="What you can do">
      <View style={{ gap: space.m }}>
        {goals.map((g) => (
          <View key={g.unit} accessible accessibilityLabel={g.done ? `Done. ${g.goal}` : `Unit ${g.unit + 1}, under way. ${g.goal}`} style={{ flexDirection: 'row', gap: space.s + 2, alignItems: 'flex-start' }}>
            <View style={{ height: type.subhead.lineHeight, justifyContent: 'center' }}>
              <Icon name={g.done ? 'checkmark' : 'circle'} size={16} color={g.done ? c.goodInk : c.accent} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ ...type.subhead, color: c.text, fontWeight: g.done ? '400' : '600' }}>{g.goal}</Text>
              {g.done ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Unit ${g.unit + 1}, under way`}</Text>}
            </View>
          </View>
        ))}
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{"Checked off when you pass the unit's check."}</Text>
      </View>
    </Section>
  );
}

function SpeedSection({ speeds }: { speeds: readonly Speed[] }) {
  const c = useTheme();
  const [picked, setPicked] = useState<number>();
  const summary = speedSummary(speeds);
  return (
    <Section title="Reading speed">
      <View style={{ gap: space.s }}>
        {summary ? (
          <>
            <Headline figure={String(summary.now)} of="words a minute" />
            <Unread><Text style={{ ...type.footnote, color: c.textSecondary }}>{summary.text}</Text></Unread>
            <SpeedChart speeds={speeds} now={summary.now} before={summary.before} latest={summary.latest} picked={picked} onPick={setPicked} />
            <Text style={{ ...type.footnote, color: c.text, fontWeight: '600' }}>{picked !== undefined && speeds[picked] ? speedText(speeds[picked]) : 'Tap a dot to see that text'}</Text>
          </>
        ) : <Text style={{ ...type.subhead, color: c.textSecondary }}>Not enough texts yet. Your speed shows once you have read 3.</Text>}
      </View>
    </Section>
  );
}

const HEIGHT = 132;
const PAD = { left: 28, right: 8, top: 10, bottom: 22 };

/** A dot for each text, oldest first, with a line at the middle of the latest ones and of the ones before. */
function SpeedChart({ speeds, now, before, latest, picked, onPick }: {
  speeds: readonly Speed[]; now: number; before?: number; latest: number; picked?: number; onPick: (i: number) => void;
}) {
  const c = useTheme();
  const unread = useUnread();
  const [width, setWidth] = useState(0);
  const top = speedTop(speeds);
  const n = speeds.length;
  const step = (width - PAD.left - PAD.right) / n;
  // Each text has a column of its own, its dot in the middle, so the columns are what a tap lands on.
  const x = (i: number) => PAD.left + (i + 0.5) * step;
  const y = (v: number) => PAD.top + (1 - Math.min(v, top) / top) * (HEIGHT - PAD.top - PAD.bottom);
  const middle = (v: number, from: number, to: number, opacity: number) => (
    <Line x1={x(from) - step * 0.4} x2={x(to) + step * 0.4} y1={y(v)} y2={y(v)} stroke={c.accent} strokeWidth={2} opacity={opacity} />
  );
  // The lines are the chart's; which texts and how fast are still being read.
  const ink = unread ? 'transparent' : c.textSecondary;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
      {width > 0 ? (
        <>
          <Svg width={width} height={HEIGHT}>
            {[0, top / 2, top].map((v) => (
              <React.Fragment key={v}>
                <Line x1={PAD.left} x2={width - PAD.right} y1={y(v)} y2={y(v)} stroke={c.border} strokeWidth={1} />
                <SvgText x={PAD.left - 6} y={y(v) + 4} textAnchor="end" fontSize={type.caption.fontSize} fill={ink}>{String(v)}</SvgText>
              </React.Fragment>
            ))}
            {before !== undefined && !unread ? middle(before, 0, n - latest - 1, 0.55) : null}
            {unread ? null : middle(now, n - latest, n - 1, 1)}
            {speeds.map((s, i) => <Circle key={i} cx={x(i)} cy={y(s.words_a_minute)} r={i === picked ? 6 : 4.5} fill={unread ? c.ghost : c.accent} stroke={c.bg} strokeWidth={2} />)}
            <SvgText x={PAD.left} y={HEIGHT - 4} fontSize={type.caption.fontSize} fill={ink}>{dayText(speeds[0].day)}</SvgText>
            <SvgText x={width - PAD.right} y={HEIGHT - 4} textAnchor="end" fontSize={type.caption.fontSize} fill={ink}>{dayText(speeds[n - 1].day)}</SvgText>
          </Svg>
          <View style={{ position: 'absolute', left: PAD.left, right: PAD.right, top: 0, bottom: 0, flexDirection: 'row' }}>
            {speeds.map((s, i) => (
              <Pressable key={i} onPress={() => { haptic.select(); onPick(i); }} accessibilityRole="button" accessibilityLabel={speedText(s)} style={{ flex: 1 }} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/** More questions than this in a week don't fit as a mark each, so the week is one bar. */
const MARKS_MAX = 15;

function EarSection({ weeks, mondayOf }: { weeks: readonly EarWeek[]; mondayOf: (weeksAgo: number) => Date }) {
  const c = useTheme();
  const unread = useUnread();
  const headline = earHeadline(weeks, mondayOf);
  return (
    <Section title="Understood by ear">
      <View style={{ gap: space.s + 2 }}>
        {headline ? (
          <>
            <Headline figure={headline.figure} of={headline.of} />
            <Text style={{ ...type.footnote, color: c.textSecondary }}>From texts you listened to before seeing their words.</Text>
            {earRows(weeks, mondayOf).map((w) => (
              <View key={w.key} accessible accessibilityLabel={`${w.label}: ${w.right} of ${w.asked}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <Unread><Text style={{ ...type.footnote, color: c.text, minWidth: 104 }}>{w.label}</Text></Unread>
                {w.asked <= MARKS_MAX ? (
                  <View style={{ flex: 1, flexDirection: 'row', gap: w.asked > 8 ? 2 : 4 }}>
                    {Array.from({ length: w.asked }, (_, i) => <View key={i} style={{ flex: 1, height: 10, borderRadius: radius.pill, backgroundColor: i < w.right && !unread ? c.countNew : c.fill }} />)}
                  </View>
                ) : <Meter value={w.right / w.asked} color={c.countNew} style={{ flex: 1, height: 10 }} />}
                <Unread><Text style={{ ...type.footnote, color: c.textSecondary, minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{`${w.right} of ${w.asked}`}</Text></Unread>
              </View>
            ))}
          </>
        ) : <Text style={{ ...type.subhead, color: c.textSecondary }}>{"No questions answered by ear yet. Today's plan brings an easy text to listen to, with questions before you see its words."}</Text>}
      </View>
    </Section>
  );
}

function SettledSection({ language, collection: { notes, cards } }: { language: Language; collection: Collection }) {
  // Only the counts are read, so no card's memory is worked out.
  const words = useMemo(() => wordsKnown({ notes, cards, now: new Date(), weightsOf: () => [] }).find((l) => l.tag.split('-')[0] === language), [notes, cards, language]);
  return words?.studied ? <Settled words={words} /> : null;
}

function Settled({ words }: { words: LanguageWords }) {
  const c = useTheme();
  const rest = words.studied - words.settled;
  return (
    <Section title="Words" footer={<Help>{`Settled means a card has gone a week or more between reviews.${rest ? ` ${rest.toLocaleString('en-US')} more ${rest === 1 ? 'has' : 'have'} been studied but not settled.` : ''}`}</Help>}>
      <View style={{ gap: space.s + 2 }}>
        <Headline figure={words.settled.toLocaleString('en-US')} of={`${words.settled === 1 ? 'word' : 'words'} settled`} />
        <Meter value={words.settled / words.studied} color={c.accent} track={c.controlEdge} label={`${words.settled.toLocaleString('en-US')} of ${words.studied.toLocaleString('en-US')} studied words settled`} style={{ height: 10 }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.l, rowGap: space.xs }}>
          <Swatch color={c.accent} label="Settled" />
          <Swatch color={c.controlEdge} label="Not settled yet" />
        </View>
      </View>
    </Section>
  );
}
