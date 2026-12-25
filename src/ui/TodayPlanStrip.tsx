import { useRouter } from 'expo-router';
import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { PlanItem } from '../tools/plan';
import { itemKey, itemName, itemRows, planLine } from '../tools/todayCard';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { PLAN_ICONS } from './planIcons';
import { MIN_TAP, radius, smooth, space, type, useTheme } from './theme';
import type { useTodayPlan } from './useTodayPlan';

/** Between two items: six fit across a phone only this close. */
const CHIP_GAP = space.xs + 1;

/**
 * Today's plan (src/tools/plan.ts) under the card on top: the minutes done of those planned, or that it's
 * finished (`planLine`), the week's days, the gear for its settings, and the day's items as small cards. An item is checked off as it's done,
 * wherever it's done. A tap puts it on the big card, which says what it is and opens it; another takes it
 * off again, for what's next. One skipped is only an outline, and its minutes aren't among those planned.
 */
export function TodayPlanStrip({ plan, shown, onPick }: {
  plan: ReturnType<typeof useTodayPlan>;
  /** The item on the big card now (`itemKey`). */
  shown?: string;
  onPick: (item: PlanItem) => void;
}) {
  const c = useTheme();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const rows = itemRows(plan.items, fontScale);
  const line = planLine(plan);
  const days = (outcome: 'all' | 'part') => plan.week.filter((d) => d.outcome === outcome).length;
  return (
    <View style={{ paddingHorizontal: space.l }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: MIN_TAP, paddingLeft: space.xs }}>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingRight: space.s }}>
          {line.done ? <Icon name="checkmark.circle.fill" size={22} color={c.countDue} effect="bounce" /> : null}
          <View style={{ flex: 1 }}>
            <Text style={{ ...type.subhead, fontWeight: '700', color: c.text, fontVariant: ['tabular-nums'] }}>{line.text}</Text>
            {line.detail ? <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{line.detail}</Text> : null}
          </View>
        </View>
        <View accessible accessibilityLabel={`This week: ${days('all')} days done, ${days('part')} partly`} style={{ flexDirection: 'row', gap: 3 }}>
          {plan.week.map((d) => (
            <View key={d.day} style={{ minWidth: 17, minHeight: 21, borderRadius: space.xs, ...smooth, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: d.outcome ? c.text : 'transparent', backgroundColor: d.outcome === 'all' ? c.text : 'transparent' }}>
              <Text maxFontSizeMultiplier={1.4} style={{ ...type.caption, fontWeight: '700', color: d.outcome === 'all' ? c.bg : d.outcome ? c.text : c.textSecondary }}>{d.letter}</Text>
            </View>
          ))}
        </View>
        <Tappable onPress={() => { haptic.tap(); router.push('/today-plan'); }} accessibilityRole="button" accessibilityLabel="Today's plan settings" style={{ width: MIN_TAP, height: MIN_TAP, marginRight: -space.s, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="gearshape" size={19} color={c.text} />
        </Tappable>
      </View>
      <View style={{ gap: CHIP_GAP }}>
        {rows.map((row) => (
          <View key={itemKey(row[0])} style={{ flexDirection: 'row', gap: CHIP_GAP }}>
            {row.map((item) => <ItemChip key={itemKey(item)} item={item} shown={shown === itemKey(item)} onPress={() => { haptic.select(); onPick(item); }} />)}
          </View>
        ))}
      </View>
      {plan.focus ? (
        <Text style={{ ...type.subhead, color: c.text, paddingTop: space.m, paddingHorizontal: space.xs }}>
          {"This week's focus: "}<Text style={{ fontWeight: '700' }}>{plan.focus}</Text>
        </Text>
      ) : null}
    </View>
  );
}

function ItemChip({ item, shown, onPress }: { item: PlanItem; shown: boolean; onPress: () => void }) {
  const c = useTheme();
  const ink = item.done ? c.cards?.onBack ?? c.text : item.skipped ? c.textSecondary : c.text;
  const words = { ...type.caption, letterSpacing: -0.2, color: ink, textAlign: 'center' } as const;
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}. ${item.detail}. ${item.skipped ? 'Skipped for today' : `About ${item.minutes} minutes${item.done ? '. Done' : ''}`}`}
      accessibilityHint={shown ? "Shows what's next on the card above" : `Puts it on the card above, where you can ${item.skipped ? 'put it back' : 'start it'}`}
      accessibilityState={{ selected: shown }}
      style={{
        flex: 1, minHeight: 76, paddingVertical: space.s, alignItems: 'center', justifyContent: 'center', gap: 2,
        borderRadius: radius.m, ...smooth, borderWidth: 1,
        borderStyle: item.skipped ? 'dashed' : 'solid',
        backgroundColor: item.done ? c.cards?.back : item.skipped ? 'transparent' : c.surface, borderColor: item.done ? c.cards?.back : item.skipped ? c.textSecondary : c.cards?.edge,
      }}
    >
      {/* Over the card's own edge, so picking one doesn't move what's in it. */}
      {shown ? <View pointerEvents="none" style={{ position: 'absolute', top: -1, bottom: -1, left: -1, right: -1, borderRadius: radius.m, ...smooth, borderWidth: 2.5, borderColor: c.text }} /> : null}
      <Icon name={item.done ? 'checkmark' : item.skipped ? 'forward.end' : PLAN_ICONS[item.kind]} size={21} color={ink} weight={item.done ? 'bold' : 'medium'} />
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ ...words, fontWeight: '600', paddingTop: 3 }}>{itemName(item)}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ ...words, fontVariant: ['tabular-nums'] }}>{item.done ? 'Done' : item.skipped ? 'Skipped' : `${item.minutes} min`}</Text>
    </Tappable>
  );
}
