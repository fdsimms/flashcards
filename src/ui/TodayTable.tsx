import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { PlanItem } from '../tools/plan';
import { slotOf } from '../tools/planSwap';
import { skipPlanItem } from '../tools/planStorage';
import { itemKey, pickOf, type PickedItem, type TodayCard, type WaitingDeck } from '../tools/todayCard';
import { ErrorNote } from './kit';
import { setSwapSource } from './planSwapSource';
import { space } from './theme';
import { TodayPlanStrip } from './TodayPlanStrip';
import { TodayTopCard } from './TodayTopCard';
import { markDeckTap } from './useAnswerTiming';
import type { useTodayPlan } from './useTodayPlan';

/**
 * What lies on the table at the top of Today: the one thing to do next on a pile of cards, and today's plan
 * under it. With the plan off, only the card, with what's waiting across every deck. It holds the plan for the
 * swap sheet, which opens over it.
 */
export function TodayTable({ plan, card, onPick, due, fresh }: {
  plan: ReturnType<typeof useTodayPlan>;
  /** What the card shows (`todayCard`), worked out by Today, which shows the totals over the decks when the card doesn't. */
  card: TodayCard;
  onPick: React.Dispatch<React.SetStateAction<PickedItem | undefined>>;
  due: number;
  fresh: number;
}) {
  const router = useRouter();
  const [problem, setProblem] = useState<{ key: string; text: string }>();
  const shown = card.kind === 'item' ? itemKey(card.item) : undefined;
  const open = async (item: PlanItem) => {
    setProblem(undefined);
    const text = await plan.open(item);
    if (text) setProblem({ key: itemKey(item), text });
  };
  const { swapFrom } = plan;
  useEffect(() => { setSwapSource(swapFrom); }, [swapFrom]);
  const swap = (item: PlanItem) => router.push({ pathname: '/plan-swap', params: { slot: slotOf(item.kind) } });
  const putBack = async (item: PlanItem) => {
    await skipPlanItem(plan.day, item, false);
    // It stays on the card, and skipping it again moves on.
    onPick((p) => (p?.key === itemKey(item) ? { ...p, skipped: false } : p));
  };
  // What a tap on the deck's own row does.
  const study = (deck: WaitingDeck) => {
    if (deck.wanikani) { router.push('/wanikani'); return; }
    markDeckTap();
    router.push({ pathname: '/review', params: { deck: deck.deck } });
  };
  return (
    <View>
      <TodayTopCard card={card} plan={plan} due={due} fresh={fresh} onOpen={open} onSwap={swap} onSkip={(item) => void skipPlanItem(plan.day, item, true)} onPutBack={putBack} onStudy={study} />
      {/* Only while the item it's about is still the one on the card. */}
      {problem && problem.key === shown ? (
        <View style={{ marginHorizontal: space.l, marginBottom: space.s }}><ErrorNote message={problem.text} /></View>
      ) : null}
      {plan.on ? <TodayPlanStrip plan={plan} shown={shown} onPick={(item) => onPick(pickOf(item, shown))} /> : null}
    </View>
  );
}
