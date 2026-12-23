import React from 'react';
import { View } from 'react-native';
import type { GoalUnit, LimitHold, ReviewLimitHold } from '../core/dailyGoal';
import { subdeckLimitWords } from '../core/subdeckLimits';
import { Button, Text, TextButton } from './kit';
import { radius, space, type, useTheme } from './theme';

/**
 * Said when a limit, and not the deck's goal, is what holds new cards back: its review limit (`GoalResult.reviewLimit`) or
 * the new card limits of the decks under it (`GoalResult.subdeckLimits`), with a button that raises it (raiseLimit.ts). Deck
 * options shows it with the goal, or with the deck's share of the daily time budget; the budget's own screen shows it in the
 * deck's row, where the button is the size of the row's other one (`row`: the deck's name, which VoiceOver adds to the button).
 */
export function LimitNotice({ deck, hold, unit, budget = false, row, onRaise }: {
  deck: string;
  hold: LimitHold;
  /** What the goal counts. A minutes goal's number of cards is worked out from how long they take, so it's "about". */
  unit: GoalUnit;
  budget?: boolean;
  row?: string;
  onRaise: (hold: LimitHold) => void;
}) {
  const c = useTheme();
  const { message, button } = 'review' in hold ? reviewLimitWords(hold.review, { unit, budget }) : subdeckLimitWords(hold.subdecks, deck, { unit, budget });
  return (
    <View style={row === undefined ? { gap: space.m } : { gap: space.s, paddingHorizontal: space.l, paddingBottom: space.s }}>
      <Text style={{ ...type.subhead, color: c.warningInk, backgroundColor: c.warningFill, borderRadius: radius.m, padding: space.m, overflow: 'hidden' }}>{message}</Text>
      {row === undefined
        ? <Button variant="secondary" size="small" label={button} onPress={() => onRaise(hold)} />
        : <TextButton label={button} accessibilityLabel={`${button} for ${row}`} onPress={() => onRaise(hold)} />}
      {'subdecks' in hold && row === undefined ? (
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{budget ? 'The budget' : 'The goal'} still decides how many new cards come in each day.</Text>
      ) : null}
    </View>
  );
}

function reviewLimitWords(hold: ReviewLimitHold, { unit, budget }: { unit: GoalUnit; budget: boolean }): { message: string; button: string } {
  const to = hold.raiseTo.toLocaleString();
  const room = budget ? `the budget has time for about ${to}` : unit === 'minutes' ? `this goal has time for about ${to}` : `this goal is ${to}`;
  return {
    message: `This deck's review limit is holding new cards back. It allows ${hold.limit.toLocaleString()} cards a day, new cards included, and ${room}.`,
    button: `Raise the review limit to ${to}`,
  };
}
