import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { goalTarget, type GoalFit, type GoalResult } from '../core/dailyGoal';
import type { DeckRow } from '../core/deckTree';
import { failureText } from '../core/failure';
import { BUDGET_LEVELS, BUDGET_WEIGHTS, budgetCandidates, budgetCardLoads, budgetKey, budgetLoads, DEFAULT_BUDGET_LEVEL, DEFAULT_BUDGET_MINUTES, levelOf, parseBudgetMinutes, type BudgetLevel, type TimeBudget as Budget } from '../core/timeBudget';
import type { DeckParams, DeckSettings } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Outcome } from './DeckDailyGoal';
import { Card, Divider, ErrorNote, Field, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, Segments, SwitchRow, Text, TextButton } from './kit';
import { readable, space, type, useTheme } from './theme';
import { addToBudget, removeFromBudget, setBudgetFit, setBudgetLevel, setBudgetMinutes, turnBudgetOff, turnBudgetOn } from './timeBudget';
import { useKeyboardScroll } from './useKeyboardScroll';
import { WorkingLine } from './WorkingMark';

const LEVEL_LABEL: Record<BudgetLevel, string> = { less: 'Less', normal: 'Normal', more: 'More' };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const deckName = (deck: string) => deck.split('::').pop() ?? deck;

/**
 * Settings, Decks and cards, Daily time budget (src/core/timeBudget.ts): one total of minutes a day across the
 * decks in it. Reviews come first; what is left goes to new cards, shared by each deck's weight. Every change
 * is made through `src/ui/timeBudget.ts`, which tunes the decks together afterward, and this screen reads
 * the result back. `decks` is the deck list, for the decks that could be added.
 */
export function TimeBudget({ repo, decks, onChanged }: { repo: Repo & AnkiLink; decks: DeckRow[]; onChanged: () => void }) {
  const c = useTheme();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [budget, setBudget] = useState<Budget | undefined | null>(null);
  const [settings, setSettings] = useState<Map<string, DeckSettings>>(new Map());
  const [params, setParams] = useState<Map<string, DeckParams>>(new Map());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [text, setText] = useState(String(DEFAULT_BUDGET_MINUTES));
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [adding, setAdding] = useState(false);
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
  }, [repo, attempt]);

  // A change goes through the budget's own queue, which tunes the decks together, then the screen and the deck list read back.
  const run = (job: () => Promise<void>) => {
    setBusy(true);
    setProblem(undefined);
    job()
      .catch((e) => { if (live.current) setProblem(failureText(e, { what: "Couldn't change the daily time budget.", next: 'Try again.' })); })
      .finally(() => { if (live.current) { setBusy(false); setAttempt((n) => n + 1); } onChanged(); });
  };

  const commit = () => {
    if (!budget) return;
    const parsed = parseBudgetMinutes(text);
    if ('error' in parsed) { setError(parsed.error); return; }
    setError(undefined);
    if (parsed.minutes !== budget.minutes) run(() => setBudgetMinutes(repo, parsed.minutes));
  };

  const tunings = budget ? [...budget.decks.keys()].map((d) => settings.get(d)?.goalTuned).filter((t): t is GoalResult => !!t && t.budget === budgetKey(budget)) : [];
  const tunedAll = !!budget && budget.decks.size > 0 && tunings.length === budget.decks.size;
  // The decks together as one tuning, for the same chart a deck's own goal shows.
  const together: GoalResult | undefined = tunedAll && budget ? {
    unit: 'minutes', ...(budget.fit === 'average' ? { fit: 'average' as const } : {}), day: tunings[0].day, goal: budget.minutes, value: 0, over: tunings.some((t) => t.over),
    newToday: tunings.reduce((n, t) => n + t.newToday, 0), loads: budgetLoads(tunings), cardLoads: budgetCardLoads(tunings),
  } : undefined;
  const borrowed = tunings.filter((t) => t.seconds?.borrowed).length;
  const candidates = budget ? budgetCandidates(decks, budget, (d) => goalTarget(d, settings.get(d), params) === 'anki') : [];

  return (
    <Screen title="Daily time budget">
      {budget === null ? <Loading error={loadError} onRetry={() => setAttempt((n) => n + 1)} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l + bottomPadding, gap: SECTION_GAP }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
          <Section>
            <Group>
              <SwitchRow
                first
                label="Keep to a daily time budget"
                hint="Franki sets how many new cards each deck below shows so that all of them together take about this long a day for the next 30 days. Reviews come first and are never held back. What is left over goes to new cards, shared by the weights below."
                value={!!budget}
                onValueChange={(on) => run(() => (on ? turnBudgetOn(repo, DEFAULT_BUDGET_MINUTES) : turnBudgetOff(repo)))}
              />
            </Group>
            {budget ? (
              <Card>
                <Field
                  label="Minutes a day"
                  value={text}
                  onChangeText={(v) => { setText(v); setError(undefined); }}
                  onEndEditing={commit}
                  keyboardType="number-pad"
                  returnKeyType="done"
                  error={!!error}
                />
                {error ? <Text style={{ ...type.subhead, color: c.danger }}>{error}</Text> : null}
                <Segments<GoalFit>
                  options={[{ value: 'ceiling', label: 'Every day' }, { value: 'average', label: 'On average' }]}
                  value={budget.fit ?? 'ceiling'}
                  onChange={(next) => { if (next !== (budget.fit ?? 'ceiling')) run(() => setBudgetFit(repo, next)); }}
                />
                <Text style={{ ...type.footnote, color: c.textSecondary }}>
                  {budget.fit === 'average'
                    ? 'Franki shows the most new cards that keep the average of the next 30 days at the total. Some days will take longer than the total.'
                    : 'Franki shows the most new cards that keep every one of the next 30 days at or under the total. One busy day can hold new cards back.'}
                </Text>
                {busy ? <WorkingLine text="Working out today's values" />
                  : problem ? <ErrorNote message={problem} />
                  : together ? (
                    <>
                      <Outcome result={together} />
                      <Text style={{ ...type.footnote, color: c.textSecondary }}>
                        {borrowed === 0
                          ? "Times are each deck's own over the last 30 days."
                          : `Times are each deck's own over the last 30 days, except ${plural(borrowed, 'deck', 'decks')} with little history, which use the average across your decks.`}
                      </Text>
                    </>
                  ) : budget.decks.size === 0 ? <Help>Add the decks to keep to this budget.</Help> : null}
              </Card>
            ) : null}
          </Section>
          {budget && budget.decks.size > 0 ? (
            <Section title="Decks in the budget" footer={<Help>A weight is a share of the time for new cards, so a deck whose cards take longer gets fewer of them at the same weight.</Help>}>
              <Group>
                {[...budget.decks].map(([deck, weight], i) => {
                  const t = settings.get(deck)?.goalTuned;
                  const mine = t && t.budget === budgetKey(budget) ? t : undefined;
                  const average = mine ? Math.round(mine.loads.reduce((n, v) => n + v, 0) / Math.max(1, mine.loads.length)) : undefined;
                  const cardsAverage = mine?.cardLoads?.length ? Math.round(mine.cardLoads.reduce((n, v) => n + v, 0) / mine.cardLoads.length) : undefined;
                  return (
                    <View key={deck} style={{ paddingHorizontal: space.l, paddingVertical: space.m, gap: space.s }}>
                      {i > 0 ? <Divider inset={space.l} /> : null}
                      <Text style={{ ...type.body, color: c.text }}>{deckName(deck)}</Text>
                      {mine ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{plural(mine.newToday, 'new card', 'new cards')} today, about {plural(average ?? 0, 'minute', 'minutes')}{cardsAverage !== undefined ? ` (${plural(cardsAverage, 'card', 'cards')})` : ''} a day</Text> : null}
                      <Segments<BudgetLevel>
                        options={BUDGET_LEVELS.map((value) => ({ value, label: LEVEL_LABEL[value] }))}
                        value={levelOf(weight)}
                        onChange={(level) => { if (BUDGET_WEIGHTS[level] !== weight) run(() => setBudgetLevel(repo, deck, level)); }}
                      />
                      <TextButton label="Remove from the budget" onPress={() => run(() => removeFromBudget(repo, deck))} />
                    </View>
                  );
                })}
              </Group>
            </Section>
          ) : null}
          {budget ? (
            <Section footer={<Help>A deck in the budget has no daily goal of its own, and its new card limit is the one the budget sets. Taking it out puts back the limit it had before.</Help>}>
              <Group>
                <TextButton label={adding ? 'Hide the decks' : 'Add a deck'} chevron={adding ? 'up' : 'down'} onPress={() => setAdding((a) => !a)} disabled={candidates.length === 0 && !adding} style={{ paddingHorizontal: space.l }} />
                {adding ? candidates.map((deck, i) => (
                  <NavRow key={deck} label={deckName(deck)} detail={deck.includes('::') ? deck.split('::').slice(0, -1).map(deckName).join(' / ') : undefined} onPress={() => { setAdding(false); run(() => addToBudget(repo, deck, DEFAULT_BUDGET_LEVEL)); }} />
                )) : null}
              </Group>
            </Section>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}
