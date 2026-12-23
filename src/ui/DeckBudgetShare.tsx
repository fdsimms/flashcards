import React from 'react';
import { View } from 'react-native';
import type { GoalResult } from '../core/dailyGoal';
import { BUDGET_LEVELS, levelOf, type BudgetLevel, type TimeBudget } from '../core/timeBudget';
import type { DeckSettings } from '../core/types';
import { Group, Help, NavRow, Segments, Text } from './kit';
import { radius, space, type, useTheme } from './theme';

const LEVEL_LABEL: Record<BudgetLevel, string> = { less: 'Less', normal: 'Normal', more: 'More' };

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** What Deck options' goal card does for a deck that shares the daily time budget instead of keeping a goal of its own. */
export interface BudgetShare {
  /** Puts this deck in the budget, turning it on first if it isn't. */
  join: () => void;
  setLevel: (level: BudgetLevel) => void;
  /** Takes this deck out of the budget, then saves a goal of its own. */
  leaveFor: (patch: Partial<DeckSettings>) => void;
  /** Opens the budget screen. */
  open: () => void;
}

/**
 * The goal section's rows for a deck in the daily time budget (src/core/timeBudget.ts): its weight, how much
 * it got today, and the way to the budget screen where the total and the other decks are. There is no
 * number to type here: the budget sets it. `notice` is what the goal section has to say about a limit
 * that holds new cards back (LimitNotice.tsx), under what the deck gets today.
 */
export function DeckBudgetShare({ settings, budget, tuned, share, notice }: {
  settings: DeckSettings;
  budget: TimeBudget | undefined;
  /** Today's tuning for the budget as it is now; undefined while it is being worked out. */
  tuned: GoalResult | undefined;
  share: BudgetShare;
  notice?: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <>
      <Text style={{ ...type.subhead, color: c.textSecondary, paddingHorizontal: space.l }}>Weight</Text>
      <Segments<BudgetLevel>
        options={BUDGET_LEVELS.map((value) => ({ value, label: LEVEL_LABEL[value] }))}
        value={levelOf(settings.budgetWeight ?? 2)}
        onChange={share.setLevel}
      />
      <View style={{ paddingHorizontal: space.l }}>
        <Help>A higher weight gives this deck more of the time the budget sets aside for new cards.</Help>
      </View>
      {tuned?.over ? (
        <Text style={{ ...type.subhead, color: c.warningInk, backgroundColor: c.warningFill, borderRadius: radius.m, padding: space.m, overflow: 'hidden' }}>
          The reviews in the budget's decks take more than {plural(tuned.goal, 'minute', 'minutes')} a day on some days, so no deck in it gets new cards until that falls.
        </Text>
      ) : null}
      {budget ? (
        <Text style={{ ...type.subhead, color: c.textSecondary, paddingHorizontal: space.l }}>
          Part of the daily time budget: {plural(budget.minutes, 'minute', 'minutes')} a day across {plural(budget.decks.size, 'deck', 'decks')}.
          {tuned ? ` Today this deck gets ${plural(tuned.value, 'new card', 'new cards')}.` : ''}
        </Text>
      ) : null}
      {notice}
      <Group>
        <NavRow first label="Open the daily time budget" detail="Settings, Decks and cards" onPress={share.open} />
      </Group>
    </>
  );
}
