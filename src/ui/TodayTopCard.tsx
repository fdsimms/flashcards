import React, { useState } from 'react';
import { View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import type { PlanItem } from '../tools/plan';
import { canSkip, canSwap } from '../tools/planSwap';
import type { TodayCard } from '../tools/todayCard';
import { CardPile } from './CardPile';
import { Figure } from './Figure';
import { Button, Icon, Text } from './kit';
import { Reveal } from './motion';
import { PLAN_ICONS } from './planIcons';
import { space, type, useTheme } from './theme';
import type { useTodayPlan } from './useTodayPlan';

type Plan = ReturnType<typeof useTodayPlan>;

/** The longest title given the largest size: past it, one or two words no longer fit a line of a phone's card. */
const SHORT_TITLE = 12;

interface ItemActions {
  /** Opens the card's item; resolves once it has opened, or couldn't. */
  onOpen: (item: PlanItem) => Promise<void>;
  /** Opens the list of what it can be swapped for, which has Skip for today under it. */
  onSwap: (item: PlanItem) => void;
  /** Skips one that can't be swapped (`canSwap`). */
  onSkip: (item: PlanItem) => void;
  /** Puts back one that was skipped. */
  onPutBack: (item: PlanItem) => Promise<void>;
}

/** The card at the top of Today (`todayCard`): an item of the plan with its button, or what's waiting across every deck. */
export function TodayTopCard({ card, plan, due, fresh, ...actions }: {
  card: TodayCard;
  plan: Plan;
  due: number;
  fresh: number;
} & ItemActions) {
  return (
    <CardPile>
      {/* Keyed by what it shows, so another item fades in instead of its words changing in place. */}
      <Reveal key={card.kind === 'item' ? card.item.title : 'counts'} rise={0} style={{ flex: 1 }}>
        {card.kind === 'item' ? <ItemCard item={card.item} plan={plan} {...actions} /> : <CountsCard why={card.plan} plan={plan} due={due} fresh={fresh} />}
      </Reveal>
    </CardPile>
  );
}

function ItemCard({ item, plan, onOpen, onSwap, onSkip, onPutBack }: { item: PlanItem; plan: Plan } & ItemActions) {
  const c = useTheme();
  const [busy, setBusy] = useState(false);
  const language = item.language ?? plan.language;
  const go = async () => {
    if (busy) return;
    setBusy(true);
    try { await (item.skipped ? onPutBack : onOpen)(item); } finally { setBusy(false); }
  };
  const label = item.skipped ? 'Put back' : item.done ? 'Open again' : 'Start';
  const quiet = item.skipped ? c.textSecondary : c.text;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Icon name={item.done ? 'checkmark.circle.fill' : PLAN_ICONS[item.kind]} size={28} color={item.done ? c.countDue : quiet} />
        <Text style={{ ...type.subhead, fontWeight: '700', color: c.textSecondary, flex: 1 }}>{language ? LANGUAGES[language].name : ''}</Text>
        <Text accessibilityLabel={item.skipped ? 'Skipped' : `About ${item.minutes} minutes`} style={{ ...type.subhead, fontWeight: '700', color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{item.skipped ? 'Skipped' : `${item.minutes} min`}</Text>
      </View>
      <View style={{ flex: 1, justifyContent: 'flex-end', paddingTop: space.l, paddingBottom: space.m, gap: space.xs }}>
        <Text accessibilityRole="header" numberOfLines={3} style={{ ...(item.title.length > SHORT_TITLE ? type.heroLong : type.hero), color: quiet }}>{item.title}</Text>
        <Text style={{ ...type.body, color: c.textSecondary }}>{item.done ? 'Done' : item.skipped ? 'Skipped for today' : item.detail}</Text>
      </View>
      {/* The second button goes under the first when large text leaves no room beside it. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <Button label={label} accessibilityLabel={`${label}: ${item.title}`} icon={item.skipped ? 'arrow.uturn.backward' : undefined} busy={busy} onPress={() => void go()} style={{ flexGrow: 1 }} />
        {canSwap(item) ? <Button label="Swap" icon="arrow.left.arrow.right" variant="secondary" accessibilityLabel={`Swap or skip: ${item.title}`} onPress={() => onSwap(item)} />
          : canSkip(item) ? <Button label="Skip" icon="forward.end" variant="secondary" accessibilityLabel={`Skip for today: ${item.title}`} onPress={() => onSkip(item)} /> : null}
      </View>
    </>
  );
}

/** What's waiting across every deck, or that nothing is, with why no item of the plan is here instead. */
function CountsCard({ why, plan, due, fresh }: { why: 'done' | 'empty' | undefined; plan: Plan; due: number; fresh: number }) {
  const c = useTheme();
  const caughtUp = due + fresh === 0;
  const line = why === 'done' ? (plan.languageName ? `Today's ${plan.languageName} plan is done` : "Today's plan is done")
    : why === 'empty' ? `Nothing to do in ${plan.languageName} today` : 'All decks';
  // The figures tick to a new value (back from studying, after a sync) rather than jumping.
  const figure = (value: number, label: string, color: string) => (
    <Figure large value={value} label={label} color={value ? color : c.textDim} style={{ flex: 1 }} />
  );
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        {caughtUp || why === 'done'
          ? <Icon name="checkmark.circle.fill" size={28} color={c.countDue} effect="bounce" />
          : <Icon name={PLAN_ICONS.reviews} size={28} color={c.text} />}
        <Text style={{ ...type.subhead, fontWeight: '700', color: c.textSecondary, flex: 1 }}>{line}</Text>
      </View>
      <View
        accessible
        accessibilityLabel={caughtUp ? 'All caught up. Nothing is due today.' : `Today: ${due} due, ${fresh} new`}
        style={{ flex: 1, justifyContent: 'flex-end', paddingTop: space.l, gap: space.xs }}
      >
        {caughtUp ? (
          <>
            <Text style={{ ...type.hero, color: c.text }}>All caught up</Text>
            <Text style={{ ...type.body, color: c.textSecondary }}>Nothing is due today.</Text>
          </>
        ) : (
          <View style={{ flexDirection: 'row', gap: space.m }}>
            {figure(due, 'due today', c.countDue)}
            {figure(fresh, 'new today', c.countNew)}
          </View>
        )}
      </View>
    </>
  );
}
