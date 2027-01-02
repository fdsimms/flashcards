import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { GOAL_DAYS, goalTarget, type GoalFit, type GoalResult, limitHold, type LimitHold, meanLoad } from '../core/dailyGoal';
import type { DeckRow } from '../core/deckTree';
import { failureText } from '../core/failure';
import { ghostWords } from '../core/ghost';
import { BUDGET_LEVELS, BUDGET_WEIGHTS, budgetCandidates, budgetCardLoads, budgetKey, budgetLoads, DEFAULT_BUDGET_LEVEL, DEFAULT_BUDGET_MINUTES, levelOf, parseBudgetMinutes, type BudgetLevel, type TimeBudget as Budget } from '../core/timeBudget';
import type { DeckParams, DeckSettings } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Outcome } from './DeckDailyGoal';
import { Form, Unread } from './Ghost';
import { ErrorNote, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, Segments, SwitchRow, Text, TextButton } from './kit';
import { SheetScroll } from './SheetScroll';
import { HoldStrip } from './HoldUndo';
import { LimitNotice } from './LimitNotice';
import { raiseLimit } from './raiseLimit';
import { NumberRow, PickerRow } from './SettingRows';
import { space, type, usePaper } from './theme';
import { addToBudget, removeFromBudget, setBudgetFit, setBudgetLevel, setBudgetMinutes, turnBudgetOff, turnBudgetOn } from './useTimeBudget';
import { useMaintainedDecks } from './maintainingPref';
import { useKeyboardScroll } from './useKeyboardScroll';
import type { UndoState } from './useUndo';
import { WorkingLine } from './WorkingMark';

const LEVEL_LABEL: Record<BudgetLevel, string> = { less: 'Less', normal: 'Normal', more: 'More' };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const deckName = (deck: string) => deck.split('::').pop() ?? deck;

/** What the page is drawn from while the budget is read, its values and its decks gray (`Form`). */
const SAMPLE_BUDGET: Budget = { minutes: DEFAULT_BUDGET_MINUTES, decks: new Map([12, 7, 9].map((n) => [ghostWords(n), BUDGET_WEIGHTS[DEFAULT_BUDGET_LEVEL]])) };
const SAMPLE_TUNING: GoalResult = { unit: 'minutes', day: '', goal: DEFAULT_BUDGET_MINUTES, value: 0, over: false, newToday: 20, loads: Array.from({ length: GOAL_DAYS }, (_, i) => DEFAULT_BUDGET_MINUTES * (0.6 + 0.3 * Math.sin(i * 1.3) ** 2)), cardLoads: [120] };

/**
 * Settings, Decks and cards, Daily time budget (src/core/timeBudget.ts): one total of minutes a day across the
 * decks in it. Reviews come first; what is left goes to new cards, shared by each deck's weight. Every change
 * is made through `src/ui/useTimeBudget.ts`, which tunes the decks together afterward, and this screen reads
 * the result back. `decks` is the deck list, for the decks that could be added. A deck whose own limits
 * hold its new cards back says so in its row, with a button that raises it.
 */
export function TimeBudget({ repo, undo, decks, onChanged }: { repo: Repo & AnkiLink; undo: UndoState; decks: DeckRow[]; onChanged: () => void }) {
  const c = usePaper();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [read, setBudget] = useState<Budget | undefined | null>(null);
  const loading = read === null;
  const budget = loading ? SAMPLE_BUDGET : read;
  const [settings, setSettings] = useState<Map<string, DeckSettings>>(new Map());
  const [params, setParams] = useState<Map<string, DeckParams>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState(String(DEFAULT_BUDGET_MINUTES));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [adding, setAdding] = useState(false);
  const maintained = useMaintainedDecks();
  const live = useRef(true);
  useEffect(() => () => { live.current = false; }, []);

  useEffect(() => {
    setLoadError(null);
    Promise.all([repo.ankiTimeBudget(), repo.listDeckSettings(), repo.listDeckParams()]).then(([b, s, p]) => {
      if (!live.current) return;
      setBudget(b);
      setSettings(s);
      setParams(p);
      if (b) setText(String(b.minutes));
    }, (e) => { if (live.current) setLoadError(failureText(e, { what: "Couldn't load the daily time budget.", next: 'Try again.' })); });
  }, [repo, attempt, undo.version]);

  // A change goes through the budget's own queue, which tunes the decks together, then the screen and the deck list read back.
  // `what` is empty for a job whose own failure says it (`raiseLimit`).
  const run = (job: () => Promise<void>, what = "Couldn't change the daily time budget.") => {
    setBusy(true);
    setProblem(undefined);
    job()
      .catch((e) => { if (live.current) setProblem(failureText(e, { what, next: 'Try again.' })); })
      .finally(() => { if (live.current) { setBusy(false); setAttempt((n) => n + 1); } onChanged(); });
  };

  const raise = (deck: string, hold: LimitHold) => run(() => raiseLimit(repo, deck, hold, (change) => undo.record(change, { strip: true })), '');

  const commit = () => {
    if (!budget) return;
    const parsed = parseBudgetMinutes(text);
    if ('error' in parsed) { setError(parsed.error); return; }
    setError(undefined);
    if (parsed.minutes !== budget.minutes) run(() => setBudgetMinutes(repo, parsed.minutes));
  };

  const tunings = budget ? [...budget.decks.keys()].map((d) => settings.get(d)?.goalTuned).filter((t): t is GoalResult => !!t && t.budget === budgetKey(budget, maintained)) : [];
  const tunedAll = !!budget && budget.decks.size > 0 && tunings.length === budget.decks.size;
  // The decks together as one tuning, for the same chart a deck's own goal shows.
  const together: GoalResult | undefined = loading ? SAMPLE_TUNING : tunedAll && budget ? {
    unit: 'minutes', ...(budget.fit === 'average' ? { fit: 'average' as const } : {}), day: tunings[0].day, goal: budget.minutes, value: 0, over: tunings.some((t) => t.over),
    newToday: tunings.reduce((n, t) => n + t.newToday, 0), averagedDays: tunings[0].averagedDays, loads: budgetLoads(tunings), cardLoads: budgetCardLoads(tunings),
  } : undefined;
  const borrowed = tunings.filter((t) => t.seconds?.borrowed).length;
  const candidates = budget ? budgetCandidates(decks, budget, (d) => goalTarget(d, settings.get(d), params) === 'anki') : [];

  return (
    <Screen title="Daily time budget" floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}>
      {loading && loadError ? <Loading error={loadError} onRetry={() => setAttempt((n) => n + 1)} /> : (
        <SheetScroll gap={SECTION_GAP} keyboard={bottomPadding} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
        <Form loading={loading} gap={SECTION_GAP}>
          <Section>
            <Group>
              <SwitchRow
                first
                label="Keep to a daily time budget"
                hint="For the decks below together. Reviews come first, and the time left goes to new cards, shared by the weights."
                value={!!budget}
                onValueChange={(on) => run(() => (on ? turnBudgetOn(repo, DEFAULT_BUDGET_MINUTES) : turnBudgetOff(repo)))}
              />
            </Group>
            {budget ? (
              <>
                <Group>
                  <NumberRow
                    first
                    label="Minutes a day"
                    value={text}
                    onChangeText={(v) => { setText(v); setError(undefined); }}
                    onEndEditing={commit}
                    error={error}
                  />
                </Group>
                <Segments<GoalFit>
                  options={[{ value: 'ceiling', label: 'Every day' }, { value: 'average', label: 'On average' }]}
                  value={budget.fit ?? 'ceiling'}
                  onChange={(next) => { if (next !== (budget.fit ?? 'ceiling')) run(() => setBudgetFit(repo, next)); }}
                />
                <Help>
                  {budget.fit === 'average'
                    ? 'The days average out at the total, over the next 30 days or until the new cards start to run out. Some days take longer.'
                    : 'None of the next 30 days goes over the total. One busy day can hold new cards back.'}
                </Help>
                {busy ? <WorkingLine text="Working out today's values" />
                  : problem ? <ErrorNote message={problem} />
                  : together ? (
                    <View style={{ gap: space.m }}>
                      <Outcome result={together} />
                      <Text style={{ ...type.footnote, color: c.textSecondary }}>
                        {borrowed === 0
                          ? "Times are each deck's own over the last 30 days."
                          : `Times are each deck's own over the last 30 days, except ${plural(borrowed, 'deck', 'decks')} with little history, which use the average across your decks.`}
                      </Text>
                    </View>
                  ) : budget.decks.size === 0 ? <Help>Add the decks to keep to this budget.</Help> : null}
              </>
            ) : null}
          </Section>
          {budget && budget.decks.size > 0 ? (
            <Section title="Decks in the budget" footer={<Help>A deck whose cards take longer gets fewer of them at the same weight.</Help>}>
              <Group>
                <Unread>
                {[...budget.decks].map(([deck, weight], i) => {
                  const t = settings.get(deck)?.goalTuned;
                  const mine = t && t.budget === budgetKey(budget, maintained) ? t : undefined;
                  const hold = mine && !busy ? limitHold(deck, settings, params) : undefined;
                  const average = mine ? Math.round(meanLoad(mine.loads, mine.averagedDays)) : undefined;
                  const cardsAverage = mine?.cardLoads?.length ? Math.round(meanLoad(mine.cardLoads, mine.averagedDays)) : undefined;
                  return (
                    <View key={deck}>
                      <PickerRow
                        first={i === 0}
                        label={deckName(deck)}
                        hint={loading ? ghostWords(44) : mine ? `${plural(mine.newToday, 'new card', 'new cards')} today, about ${plural(average ?? 0, 'minute', 'minutes')}${cardsAverage !== undefined ? ` (${plural(cardsAverage, 'card', 'cards')})` : ''} a day` : undefined}
                        options={BUDGET_LEVELS.map((value) => ({ value, label: LEVEL_LABEL[value] }))}
                        value={levelOf(weight)}
                        onChange={(level) => { if (BUDGET_WEIGHTS[level] !== weight) run(() => setBudgetLevel(repo, deck, level)); }}
                      />
                      {hold ? <LimitNotice deck={deck} hold={hold} unit="minutes" budget row={deckName(deck)} onRaise={(h) => raise(deck, h)} /> : null}
                      <View style={{ paddingHorizontal: space.l, paddingBottom: space.s }}>
                        <TextButton label="Remove from the budget" onPress={() => run(() => removeFromBudget(repo, deck))} />
                      </View>
                    </View>
                  );
                })}
                </Unread>
              </Group>
            </Section>
          ) : null}
          {budget ? (
            <Section footer={<Help>A deck in the budget has no daily goal of its own. Taking it out puts back the new card limit it had before.</Help>}>
              <Group>
                <TextButton label={adding ? 'Hide the decks' : 'Add a deck'} chevron={adding ? 'up' : 'down'} onPress={() => setAdding((a) => !a)} disabled={candidates.length === 0 && !adding} style={{ paddingHorizontal: space.l }} />
                {adding ? candidates.map((deck, i) => (
                  <NavRow key={deck} label={deckName(deck)} detail={deck.includes('::') ? deck.split('::').slice(0, -1).map(deckName).join(' / ') : undefined} onPress={() => { setAdding(false); run(() => addToBudget(repo, deck, DEFAULT_BUDGET_LEVEL)); }} />
                )) : null}
              </Group>
            </Section>
          ) : null}
        </Form>
        </SheetScroll>
      )}
    </Screen>
  );
}
