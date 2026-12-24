import React, { useState } from 'react';
import { View } from 'react-native';
import type { PlanItem } from '../tools/plan';
import { itemKey, todayCard, type PickedItem } from '../tools/todayCard';
import { ErrorNote } from './kit';
import { space } from './theme';
import { TodayPlanStrip } from './TodayPlanStrip';
import { TodayTopCard } from './TodayTopCard';
import type { useTodayPlan } from './useTodayPlan';

/**
 * What lies on the table at the top of Today: the one thing to do next on a pile of cards, and today's plan
 * under it. With the plan off, only the card, with what's waiting across every deck.
 */
export function TodayTable({ plan, due, fresh }: { plan: ReturnType<typeof useTodayPlan>; due: number; fresh: number }) {
  const [picked, setPicked] = useState<PickedItem>();
  const [problem, setProblem] = useState<{ key: string; text: string }>();
  const card = todayCard(plan, picked);
  const shown = card.kind === 'item' ? itemKey(card.item) : undefined;
  const open = async (item: PlanItem) => {
    setProblem(undefined);
    const text = await plan.open(item);
    if (text) setProblem({ key: itemKey(item), text });
  };
  return (
    <View>
      <TodayTopCard card={card} plan={plan} due={due} fresh={fresh} onOpen={open} />
      {/* Only while the item it's about is still the one on the card. */}
      {problem && problem.key === shown ? (
        <View style={{ marginHorizontal: space.l, marginBottom: space.s }}><ErrorNote message={problem.text} /></View>
      ) : null}
      {plan.on ? <TodayPlanStrip plan={plan} shown={shown} onPick={(item) => setPicked({ key: itemKey(item), done: !!item.done })} /> : null}
    </View>
  );
}
