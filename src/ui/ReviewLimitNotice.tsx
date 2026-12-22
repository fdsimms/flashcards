import React from 'react';
import { View } from 'react-native';
import type { GoalUnit, ReviewLimitHold } from '../core/dailyGoal';
import { Button, Text, TextButton } from './kit';
import { radius, space, type, useTheme } from './theme';

/**
 * Said when a deck's review limit, and not its goal, is what holds new cards back (`GoalResult.reviewLimit`),
 * with a button that raises it for this deck (raiseReviewLimit.ts). Deck options shows it with the goal, or
 * with the deck's share of the daily time budget; the budget's own screen shows it in the deck's row, where the
 * button is the size of the row's other one (`row`: the deck's name, which VoiceOver adds to the button).
 */
export function ReviewLimitNotice({ hold, unit, budget, row, onRaise }: {
  hold: ReviewLimitHold;
  /** What the goal counts. A minutes goal's number of cards is worked out from how long they take, so it's "about". */
  unit: GoalUnit;
  budget?: boolean;
  row?: string;
  onRaise: (limit: number) => void;
}) {
  const c = useTheme();
  const to = hold.raiseTo.toLocaleString();
  const label = `Raise the review limit to ${to}`;
  const room = budget ? `the budget has time for about ${to}` : unit === 'minutes' ? `this goal has time for about ${to}` : `this goal is ${to}`;
  return (
    <View style={row === undefined ? { gap: space.m } : { gap: space.s, paddingHorizontal: space.l, paddingBottom: space.s }}>
      <Text style={{ ...type.subhead, color: c.warningInk, backgroundColor: c.warningFill, borderRadius: radius.m, padding: space.m, overflow: 'hidden' }}>
        This deck's review limit is holding new cards back. It allows {hold.limit.toLocaleString()} cards a day, new cards included, and {room}.
      </Text>
      {row === undefined
        ? <Button variant="secondary" size="small" label={label} onPress={() => onRaise(hold.raiseTo)} />
        : <TextButton label={label} accessibilityLabel={`${label} for ${row}`} onPress={() => onRaise(hold.raiseTo)} />}
    </View>
  );
}
