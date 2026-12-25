import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { cardHomeDeck, isInDeck } from '../core/deckTree';
import { failureText } from '../core/failure';
import { paramsForDeck } from '../core/scheduler';
import {
  answerButtons, answerCalendar, answersByHour, answersFrom, calendarStart, computeStats, durationText, intervalGroups, intervalText,
  MATURE_DAYS, retentionGapLine, retentionTarget, STATS_RANGES, subdeckLevels, trueRetention, type Answer,
} from '../core/stats';
import type { Card, DeckParams, Note } from '../core/types';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { WANIKANI_SCOPE } from '../wanikani/log';
import { Chip, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, Segments, Text } from './kit';
import { SheetScroll } from './SheetScroll';
import { AnswerButtonsBox, HoursBox, RetentionTable } from './StatsAnswers';
import { Bars } from './StatsBars';
import { StatFigures, StatSection } from './StatsPieces';
import { StatsSkeleton } from './StatsSkeleton';
import { ForecastBox } from './StatsForecast';
import { AnswerCalendar } from './StatsCalendar';
import { hairline, space, type, useTheme } from './theme';
import { WordsKnown } from './WordsKnown';
import { Figure } from './Figure';

/** How many study days the charts cover, back and ahead. */
const DAYS = 30;

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const dayLabel = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/**
 * Study statistics for the whole collection or one deck with its subdecks (a top-level deck, then
 * a row of chips per level of subdecks under it): today, the next 30 days' reviews, the last 30
 * days' answers, a year's calendar of answers with the streak, cards by stage and by interval, the
 * answer buttons and the hours of the day over a range chosen, and retention by period. The numbers come from src/core/stats.ts; this screen only
 * gathers and shows them, and opens Trouble cards. WaniKani's answers given here (`wanikani`, src/wanikani/log.ts) count
 * with the rest and have a chip of their own; its items aren't cards, so the charts about cards
 * leave them out.
 */
export function Stats({ repo, wanikani = [], onTrouble, onWeek }: { repo: Repo & AnkiLink; wanikani?: Answer[]; onTrouble: () => void; /** Opens the weekly review (src/core/week.ts). */ onWeek: () => void }) {
  const [data, setData] = useState<{ notes: Note[]; cards: Card[]; answers: Answer[]; params: Map<string, DeckParams>; now: Date; dayStartsAtHour: number }>();
  const [scope, setScope] = useState<string | null>(null);
  const [rangeDays, setRangeDays] = useState(STATS_RANGES[0].days);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setError(undefined);
    (async () => {
      // After the answers Review has shown but not yet written (src/core/writeQueue.ts).
      await reviewWrites.idle();
      const now = new Date();
      const { dayStartsAtHour } = await repo.collectionSettings();
      // The calendar's year, which also reaches back past the first day the 30-day charts show,
      // so a card first answered before then isn't counted new today.
      const since = calendarStart(now, dayStartsAtHour);
      const [notes, cards, reviews, revlog, params] = await Promise.all([
        repo.listNotes(), repo.listCards(), repo.listReviews(since), repo.ankiReviewLog(since), repo.listDeckParams(),
      ]);
      setData({ notes, cards, answers: answersFrom({ revlog, reviews, cards }), params, now, dayStartsAtHour });
    })().catch((e) => setError(failureText(e, { what: "Couldn't load the stats.", next: 'Try again.' })));
  }, [repo, attempt]);

  const decks = useMemo(() => [...new Set((data?.notes ?? []).map((n) => n.deck))], [data]);
  const tops = useMemo(() => [
    ...[...new Set(decks.map((d) => d.split('::')[0]))].sort((a, b) => a.localeCompare(b)),
    ...(wanikani.length ? [WANIKANI_SCOPE] : []),
  ], [decks, wanikani.length]);
  const onWaniKani = scope === WANIKANI_SCOPE;
  const levels = useMemo(() => (onWaniKani ? [] : subdeckLevels(decks, scope)), [decks, scope, onWaniKani]);
  const range = STATS_RANGES.find((r) => r.days === rangeDays) ?? STATS_RANGES[0];

  const stats = useMemo(() => {
    if (!data) return undefined;
    const deckOf = new Map(data.notes.map((n) => [n.id, n.deck]));
    const cards = scope === null ? data.cards : scope === WANIKANI_SCOPE ? [] : data.cards.filter((card) => isInDeck(cardHomeDeck(card, deckOf.get(card.noteId) ?? ''), scope));
    const ids = new Set(cards.map((card) => card.id));
    const answers = scope === null ? [...data.answers, ...wanikani] : scope === WANIKANI_SCOPE ? wanikani : data.answers.filter((a) => ids.has(a.cardId));
    const { now, dayStartsAtHour } = data;
    // Within the year of answers loaded (`calendarStart`), which no range goes past.
    const since = calendarStart(now, dayStartsAtHour, rangeDays);
    return {
      ...computeStats({ cards, answers, now, dayStartsAtHour, days: DAYS }),
      // The cards in view, for Words you know.
      cards,
      // What sets how often a review is passed in the forecast: the cards' answers, not WaniKani's.
      cardAnswers: scope === null ? data.answers : scope === WANIKANI_SCOPE ? [] : answers,
      calendar: answerCalendar({ answers, now, dayStartsAtHour }),
      intervals: intervalGroups(cards),
      buttons: answerButtons({ answers, since }),
      hours: answersByHour({ answers, since, dayStartsAtHour }),
      retention: trueRetention({ answers, now, dayStartsAtHour }),
      // Each review against its own deck's desired retention: a deck's subdecks can each have their own.
      aim: scope === WANIKANI_SCOPE ? null : retentionTarget({
        answers, since: calendarStart(now, dayStartsAtHour, 30),
        targetOf: (() => {
          const home = new Map(cards.map((card) => [card.id, cardHomeDeck(card, deckOf.get(card.noteId) ?? '')]));
          return (cardId: string) => { const d = home.get(cardId); return d === undefined ? undefined : paramsForDeck(d, data.params)?.desiredRetention; };
        })(),
      }),
    };
  }, [data, scope, wanikani, rangeDays]);

  const target = scope !== null && data ? paramsForDeck(scope, data.params)?.desiredRetention : undefined;

  return (
    <Screen title="Stats">
      {!stats ? error ? <Loading error={error} onRetry={() => setAttempt((n) => n + 1)} />
        : <StatsSkeleton days={DAYS} today={<TodayFigures today={{ answered: 120, takenMs: 1_500_000, newCards: 20, again: 12 }} wanikani={false} />} /> : (
        <SheetScroll
          gap={SECTION_GAP}
          top={(
            <View style={{ gap: space.m }}>
              {tops.length > 1 ? (
                <ChipRow>
                  {[null, ...tops].map((d) => (
                    <Chip key={d ?? '*'} label={d ?? 'All decks'} selected={d === null ? scope === null : scope !== null && (scope === d || (d !== WANIKANI_SCOPE && isInDeck(scope, d)))} onPress={() => setScope(d)} />
                  ))}
                </ChipRow>
              ) : null}
              {levels.map(({ parent, children }) => (
                <ChipRow key={parent}>
                  <Chip label={`All of ${parent.split('::').pop()}`} selected={scope === parent} onPress={() => setScope(parent)} />
                  {children.map((d) => (
                    <Chip key={d} label={d.split('::').pop()!} selected={scope !== null && isInDeck(scope, d)} onPress={() => setScope(d)} />
                  ))}
                </ChipRow>
              ))}
              <TodayFigures today={stats.today} wanikani={onWaniKani} />
            </View>
          )}
        >
          {onWaniKani || !data ? null : <WordsKnown notes={data.notes} cards={stats.cards} params={data.params} now={data.now} />}

          {onWaniKani ? (
            <Help>Only answers you give in Franki show here, not ones from wanikani.com.</Help>
          ) : null}

          {onWaniKani || !data ? null : (
            <ForecastBox
              repo={repo} data={data} answers={stats.cardAnswers} scope={scope} decks={decks}
              fallback={{ days: stats.forecast, overdue: stats.overdue }} days={DAYS}
            />
          )}

          <StatSection title={`Answers in the last ${DAYS} days`}>
            <Bars
              bars={stats.past.map((d) => ({ start: d.start, value: d.learn + d.review + d.relearn, takenMs: d.takenMs }))}
              describe={(d, i, all) => [i === all - 1 ? 'Today' : dayLabel(d.start), `${plural(d.value, 'answer', 'answers')}${d.takenMs ? `, ${durationText(d.takenMs)}` : ''}`]}
              first={`${DAYS - 1} days ago`} last="Today"
            />
            <PastFigures past={stats.past} />
          </StatSection>

          <AnswerCalendar calendar={stats.calendar} />

          <Section title="Over the last">
            <Segments
              options={STATS_RANGES.map((r) => ({ value: r.days, label: r.label }))}
              value={range.days}
              onChange={setRangeDays}
            />
          </Section>
          {onWaniKani ? null : <AnswerButtonsBox buttons={stats.buttons} />}
          <HoursBox hours={stats.hours} />

          {onWaniKani ? null : (
          <>
          <StatSection title="Cards">
            <View>
              <Row first label="New" value={stats.counts.new} />
              <Row label="Learning" value={stats.counts.learning} />
              <Row label="Relearning" hint="Forgotten, and being learned again" value={stats.counts.relearning} />
              <Row label="Young" hint={`Reviews less than ${MATURE_DAYS} days apart`} value={stats.counts.young} />
              <Row label="Mature" hint={`Reviews ${MATURE_DAYS} days or more apart`} value={stats.counts.mature} />
              <Row label="Suspended" value={stats.counts.suspended} />
              <Row label="Buried" hint="Held back until tomorrow" value={stats.counts.buried} />
            </View>
          </StatSection>

          <StatSection title="Review intervals">
            <Bars
              bars={stats.intervals.groups.map((g) => ({ label: g.label, value: g.cards }))}
              describe={(g) => [g.label, plural(g.value, 'card', 'cards')]}
              first="1 day" last="Over 2 years" peak="Most cards"
            />
            {stats.intervals.total ? (
              <StatFigures columns={2} figures={[
                { value: intervalText(stats.intervals.average), label: 'on average' },
                { value: intervalText(stats.intervals.longest), label: 'longest' },
              ]} />
            ) : <Help>No cards in review yet.</Help>}
          </StatSection>
          </>
          )}

          <StatSection title="Remembered">
            <Help>
              {onWaniKani
                ? 'Reviews answered right the first time, meaning and reading.'
                : 'Reviews not answered Again.'}
            </Help>
            <RetentionTable rows={stats.retention} splitByAge={!onWaniKani} />
            {stats.aim?.mixed
              ? <Help>The decks here aim for {Math.round(stats.aim.target * 100)}% on average.</Help>
              : target ? <Help>This deck aims for {Math.round(target * 100)}%.</Help> : null}
            {stats.aim && retentionGapLine(stats.aim) ? <Help>{retentionGapLine(stats.aim)}</Help> : null}
          </StatSection>

          {onWaniKani ? null : (
            <Group>
              <NavRow first icon={{ name: 'calendar' }} label="Your week" detail="Words learned, time and what you missed most, week by week" onPress={onWeek} />
              <NavRow icon={{ name: 'exclamationmark.triangle' }} label="Trouble cards" detail="The cards you forget most, and what to do about them" onPress={onTrouble} />
            </Group>
          )}
        </SheetScroll>
      )}
    </Screen>
  );
}

/** A row of decks to pick from, scrolling sideways to the screen's edges. */
function ChipRow({ children }: { children: React.ReactNode }) {
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l }}>{children}</ScrollView>;
}

/** Today's numbers, on the table itself. */
function TodayFigures({ today, wanikani }: { today: ReturnType<typeof computeStats>['today']; wanikani: boolean }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s, paddingHorizontal: space.xs }}>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Today</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.m }}>
        <Figure large style={{ width: '50%' }} value={today.answered.toLocaleString()} label={today.answered === 1 ? 'answer' : 'answers'} />
        <Figure large style={{ width: '50%' }} value={durationText(today.takenMs)} label="studying" />
        <Figure large style={{ width: '50%' }} value={today.newCards.toLocaleString()} label={wanikani ? 'lessons' : 'new cards'} />
        <Figure large style={{ width: '50%' }} value={today.again.toLocaleString()} label={wanikani ? 'missed along the way' : 'answered Again'} />
      </View>
    </View>
  );
}

/** The last 30 days' numbers under their chart: days studied, answers, and the time, once there is some. */
function PastFigures({ past }: { past: { learn: number; review: number; relearn: number; takenMs: number }[] }) {
  const total = past.reduce((n, d) => n + d.learn + d.review + d.relearn, 0);
  if (!total) return <Help>Nothing answered in this time.</Help>;
  const studied = past.filter((d) => d.learn + d.review + d.relearn > 0).length;
  const time = past.reduce((n, d) => n + d.takenMs, 0);
  return (
    <StatFigures figures={[
      { value: `${studied} of ${past.length}`, label: 'days studied' },
      { value: total, label: total === 1 ? 'answer' : 'answers' },
      ...(time ? [{ value: durationText(time), label: 'studying' }] : []),
    ]} />
  );
}

function Row({ label, hint, value, first }: { label: string; hint?: string; value: number; first?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s + 2, ...(first ? null : { borderTopWidth: hairline, borderColor: c.border }) }}>
      <View style={{ flex: 1 }}>
        <Text style={{ ...type.body, color: c.text }}>{label}</Text>
        {hint ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text> : null}
      </View>
      <Text style={{ ...type.headline, color: c.text, fontVariant: ['tabular-nums'] }}>{value.toLocaleString()}</Text>
    </View>
  );
}
