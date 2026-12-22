import { usePreventRemove } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { GOAL_DAYS, goalFitOf, goalUnitOf, parseDailyGoal, type GoalFit, type GoalResult, type GoalSeconds, type GoalTarget, type GoalUnit, meanLoad, type ReviewLimitHold } from '../core/dailyGoal';
import { failureText } from '../core/failure';
import { NEW_WHILE_MAINTAINING } from '../core/maintaining';
import { hasGoal, inBudget, type TimeBudget } from '../core/timeBudget';
import type { DeckSettings } from '../core/types';
import { Bars } from './StatsBars';
import { DeckBudgetShare, type BudgetShare } from './DeckBudgetShare';
import { Card, ErrorNote, Group, Help, Section, Segments, SwitchRow, Text } from './kit';
import { ReviewLimitNotice } from './ReviewLimitNotice';
import { NumberRow } from './SettingRows';
import { WorkingLine } from './WorkingMark';
import { radius, space, type, useTheme } from './theme';

/** What a goal starts at when it is turned on, or its unit is changed: a number nobody has typed. */
const DEFAULT_GOAL: Record<GoalUnit, number> = { cards: 100, minutes: 20 };

/** What the goal counts, or that the deck shares the daily time budget instead of keeping a goal of its own. */
type Mode = GoalUnit | 'shared';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/**
 * Deck options' "Keep to a daily goal" (src/core/dailyGoal.ts): the switch, whether the goal counts cards
 * or minutes, the goal, and what today's tuning set, with the month it expects. Saving goes through Deck options' own queue
 * (`onChange`); `retune` works today's value out again once the save has landed and reads the
 * screen back, so the deck list follows. `turnOff` turns the goal off and puts back the value it
 * replaced (`goalTurnedOff`). Turning the goal on turns the progress gate off. A deck in the Anki collection
 * can also choose Shared, which puts it in the daily time budget (`share`, DeckBudgetShare.tsx). `raiseLimit`
 * raises the deck's review limit when that is what holds new cards back (`hold`), and works today's value out again.
 */
export function DeckDailyGoal({ settings, maintaining, target, onChange, retune, hold, raiseLimit, turnOff, budget, share }: {
  settings: DeckSettings;
  /** The deck's language is being maintained (src/core/maintaining.ts), so the goal sets nothing until it's learned again. */
  maintaining: boolean;
  /** What the goal sets for this deck (`goalTarget`); undefined hides the section. */
  target: GoalTarget | undefined;
  onChange: (patch: Partial<DeckSettings>) => void;
  retune: () => Promise<void>;
  /** The review limit holding new cards back (`reviewLimitHold`). */
  hold: ReviewLimitHold | undefined;
  raiseLimit: (limit: number) => Promise<void>;
  turnOff: () => void;
  /** The daily time budget as it is, or undefined when it is off. */
  budget: TimeBudget | undefined;
  /** What Shared does; undefined where this deck can't be in the budget. */
  share: BudgetShare | undefined;
}) {
  const c = useTheme();
  const on = hasGoal(settings);
  const unit = goalUnitOf(settings);
  const fit = goalFitOf(settings);
  const mode: Mode = inBudget(settings) ? 'shared' : unit;
  const [text, setText] = useState(String(settings.dailyGoal ?? DEFAULT_GOAL[unit]));
  const [error, setError] = useState<string>();
  // How many retunes are running. Switching tabs or editing the goal again starts another while the
  // last is still going, so a flag the first one clears would hide the line while the second works.
  const [running, setRunning] = useState(0);
  const busy = running > 0;
  const [problem, setProblem] = useState<string>();
  useEffect(() => { if (settings.dailyGoal !== undefined) setText(String(settings.dailyGoal)); }, [settings.dailyGoal]);

  const run = (job: () => Promise<void>, what?: string) => {
    setRunning((n) => n + 1);
    setProblem(undefined);
    job()
      .catch((e) => setProblem(failureText(e, { what, next: 'Try again.' })))
      .finally(() => setRunning((n) => n - 1));
  };
  const work = (patch: Partial<DeckSettings>) => {
    onChange(patch);
    run(retune, "Couldn't work out today's value.");
  };
  const raise = (limit: number) => run(() => raiseLimit(limit)); // its failure says what failed (`raiseReviewLimit`)

  // Leaving with a goal still being typed saves it (and works its value out behind the screen). A
  // goal that can't be used keeps the screen open with its reason, rather than being dropped.
  const typing = !!target && on && mode !== 'shared' && text !== String(settings.dailyGoal);
  usePreventRemove(typing, ({ repeat }) => {
    const parsed = parseDailyGoal(text, unit);
    if ('error' in parsed) { setError(parsed.error); return; }
    work({ dailyGoal: parsed.goal });
    repeat();
  });
  if (!target) return null;

  const toggle = (next: boolean) => {
    setError(undefined);
    if (!next) { turnOff(); return; }
    const parsed = parseDailyGoal(text, unit);
    const goal = 'goal' in parsed ? parsed.goal : DEFAULT_GOAL[unit];
    if (!('goal' in parsed)) setText(String(DEFAULT_GOAL[unit]));
    work({ dailyGoal: goal, gateCap: undefined });
  };

  // A number typed for one unit means nothing in the other (100 cards is not 100 minutes), so the new unit starts at its own default.
  const changeMode = (next: Mode) => {
    if (next === mode) return;
    setError(undefined);
    if (next === 'shared') { share?.join(); return; }
    setText(String(DEFAULT_GOAL[next]));
    const patch: Partial<DeckSettings> = { dailyGoal: DEFAULT_GOAL[next], goalUnit: next === 'minutes' ? 'minutes' : undefined, goalTuned: undefined };
    // Out of the budget first, which puts back the limit from before it and tunes the decks left in it.
    if (mode === 'shared') share?.leaveFor(patch);
    else work(patch);
  };

  // Which way the goal holds is worked out again at once, like a new number: the old tuning was for the other.
  const changeFit = (next: GoalFit) => {
    if (next === fit) return;
    work({ goalFit: next === 'average' ? 'average' : undefined });
  };

  const commit = () => {
    if (!on) return;
    const parsed = parseDailyGoal(text, unit);
    if ('error' in parsed) { setError(parsed.error); return; }
    setError(undefined);
    if (parsed.goal !== settings.dailyGoal) work({ dailyGoal: parsed.goal });
  };

  // The reason is for the text it was worked out for. The field can be rewritten from the saved goal
  // (the effect above) without going through onChangeText, which would leave a stale reason under a valid number.
  const shownError = error && 'error' in parseDailyGoal(text, unit) ? error : undefined;

  const tuned = maintaining ? undefined : mode === 'shared'
    ? (settings.goalTuned?.budget !== undefined ? settings.goalTuned : undefined)
    : settings.goalTuned && settings.goalTuned.goal === settings.dailyGoal && (settings.goalTuned.unit ?? 'cards') === unit && (settings.goalTuned.fit ?? 'ceiling') === fit ? settings.goalTuned : undefined;
  const notice = tuned && hold ? <ReviewLimitNotice hold={hold} unit={mode === 'cards' ? 'cards' : 'minutes'} budget={mode === 'shared'} onRaise={raise} /> : null;
  const working = <WorkingLine text="Working out today's value" />;
  return (
    <Section footer={on && maintaining ? <Help>{`New cards: ${NEW_WHILE_MAINTAINING}`}</Help> : on && tuned && !busy ? <Help>{summary(tuned, target)}</Help> : undefined}>
      <Group>
        <SwitchRow
          first
          label="Keep to a daily goal"
          hint={mode === 'shared'
            ? 'Each study day, Franki sets how many new cards this deck shows from the daily time budget. Reviews come first and are never held back.'
            : unit === 'minutes'
            ? `Each study day, Franki sets how many new cards this deck shows so that reviews and new cards together take about this long a day for the next ${GOAL_DAYS} days. It works from how long you took in this deck over the last 30 days. Reviews are never held back to meet the goal.`
            : `Each study day, Franki sets how many new cards this deck shows so that reviews and new cards together stay at or under this many a day for the next ${GOAL_DAYS} days. It works from your answers in this deck over the last 30 days. Reviews are never held back to meet the goal.`}
          value={on}
          onValueChange={toggle}
        />
      </Group>
      {on ? (
        <>
          <Segments<Mode>
            options={[{ value: 'cards', label: 'Cards' }, { value: 'minutes', label: 'Minutes' }, ...(share ? [{ value: 'shared' as const, label: 'Shared' }] : [])]}
            value={mode}
            onChange={changeMode}
          />
          {mode === 'shared' && share ? <DeckBudgetShare settings={settings} budget={budget} tuned={tuned} share={share} notice={busy ? working : problem ? <ErrorNote message={problem} /> : notice} /> : (
            <>
              <Group>
                <NumberRow
                  first
                  label={unit === 'minutes' ? 'Minutes a day' : 'Cards a day'}
                  value={text}
                  onChangeText={(v) => { setText(v); setError(undefined); }}
                  onEndEditing={commit}
                  error={shownError}
                />
              </Group>
              <Segments<GoalFit>
                options={[{ value: 'ceiling', label: 'Every day' }, { value: 'average', label: 'On average' }]}
                value={fit}
                onChange={changeFit}
              />
              <View style={{ paddingHorizontal: space.l }}>
                <Help>
                  {fit === 'average'
                    ? `Franki shows the most new cards that keep the average day at the goal, over the next ${GOAL_DAYS} days or until the new cards start to run out. Some days will take longer than the goal.`
                    : `Franki shows the most new cards that keep every one of the next ${GOAL_DAYS} days at or under the goal. One busy day can hold new cards back.`}
                </Help>
              </View>
              {busy ? working
                : problem ? <ErrorNote message={problem} />
                : tuned ? <Card><Outcome result={tuned} notice={notice} /></Card> : null}
            </>
          )}
        </>
      ) : null}
    </Section>
  );
}

/**
 * Today's value and the month expected at it, under the goal's line. The daily time budget's screen shows its decks'
 * together with this (TimeBudget.tsx). `notice` goes under the figures it explains (ReviewLimitNotice.tsx).
 */
export function Outcome({ result, notice }: { result: GoalResult; notice?: React.ReactNode }) {
  const c = useTheme();
  const minutes = result.unit === 'minutes';
  const averaged = result.fit === 'average';
  // An average's figures are over the days it was held to; a ceiling's over every day shown.
  const days = result.averagedDays ?? result.loads.length;
  const average = Math.round(meanLoad(result.loads, days));
  const worst = Math.round(averaged ? meanLoad(result.loads, days) : Math.max(...result.loads));
  // A minutes goal also says how many cards that is, since minutes alone don't say how big a session is.
  const cardsAverage = minutes && result.cardLoads?.length ? Math.round(meanLoad(result.cardLoads, days)) : undefined;
  return (
    <View style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.s }}>
        <Figure value={result.newToday} label="new today" color={c.countNew} />
        <Figure value={average} label={minutes ? 'minutes a day expected' : 'cards a day expected'} color={c.countDue} approximate />
        {cardsAverage !== undefined ? <Figure value={cardsAverage} label="cards a day expected" color={c.countDue} approximate /> : null}
      </View>
      {days < result.loads.length ? (
        <Text style={{ ...type.footnote, color: c.textSecondary }}>Averaged over the next {days} days, while new cards last.</Text>
      ) : null}
      {result.over ? (
        <Text style={{ ...type.subhead, color: c.warningInk, backgroundColor: c.warningFill, borderRadius: radius.m, padding: space.m, overflow: 'hidden' }}>
          {minutes
            ? `Even with no new cards, ${averaged ? 'about' : 'up to'} ${plural(worst, 'minute', 'minutes')} a day of reviews ${worst === 1 ? 'is' : 'are'} expected ${averaged ? 'on average ' : ''}over the next ${GOAL_DAYS} days. New cards stay off until that falls to ${result.goal.toLocaleString()}.`
            : `Even with no new cards, ${averaged ? 'about' : 'up to'} ${plural(worst, 'review', 'reviews')} a day ${worst === 1 ? 'is' : 'are'} expected ${averaged ? 'on average ' : ''}over the next ${GOAL_DAYS} days. New cards stay off until that falls to ${result.goal.toLocaleString()}.`}
        </Text>
      ) : null}
      {notice}
      <Bars
        bars={result.loads.map((value) => ({ value }))}
        describe={(d, i) => [i === 0 ? 'Today' : `In ${plural(i, 'day', 'days')}`, minutes ? `about ${plural(Math.round(d.value), 'minute', 'minutes')}${result.cardLoads?.[i] !== undefined ? `, ${plural(result.cardLoads[i], 'card', 'cards')}` : ''}` : `about ${plural(d.value, 'card', 'cards')}`]}
        first="Today"
        last={`In ${GOAL_DAYS - 1} days`}
        goal={result.goal}
      />
      {result.seconds ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{basis(result.seconds)}</Text> : null}
      {result.seconds?.skill ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{skillBasis(result.seconds.skill)}</Text> : null}
    </View>
  );
}

/** The seconds skill cards are timed at, apart from words. */
function skillBasis(s: { review: number; new: number }): string {
  return `Skill cards: about ${plural(Math.round(s.review), 'second', 'seconds')} a review and ${plural(Math.round(s.new), 'second', 'seconds')} a new card.`;
}

/** Where a minutes goal's seconds came from, said so a limit that looks off can be traced. */
function basis(s: GoalSeconds): string {
  const times = `about ${plural(Math.round(s.review), 'second', 'seconds')} a review and ${plural(Math.round(s.new), 'second', 'seconds')} a new card`;
  if (!s.borrowed) return `From your last 30 days in this deck: ${times}.`;
  if (s.guessed) return `Nothing has been timed yet, so this uses typical times: ${times}.`;
  return `This deck has ${plural(s.answers, 'timed review', 'timed reviews')} so far, so this uses the average across your decks: ${times}.`;
}

function Figure({ value, label, color, approximate }: { value: number; label: string; color: string; approximate?: boolean }) {
  const c = useTheme();
  return (
    <View>
      <Text style={{ ...type.title, color, fontVariant: ['tabular-nums'] }}>{approximate ? `about ${value.toLocaleString()}` : value.toLocaleString()}</Text>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{label}</Text>
    </View>
  );
}

/** What the tuning set, said under the card. */
function summary(r: GoalResult, target: GoalTarget): string {
  const where = target === 'anki'
    ? "It's this deck's own daily new card limit in Anki, so the other decks on its Anki options keep theirs."
    : "It's this deck's daily new card limit.";
  return `${plural(r.value, 'new card', 'new cards')} a day today. ${where} Turning the goal off puts back the limit from before the goal.`;
}
