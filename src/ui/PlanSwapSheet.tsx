import { useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { ghostWords, nothing } from '../core/ghost';
import { LANGUAGES } from '../reader/languages';
import type { PlanItem } from '../tools/plan';
import { swapGroups, titleUnder, type SwapGroup, type SwapSlot } from '../tools/planSwap';
import { skipPlanItem, swapPlanItem } from '../tools/planStorage';
import { Ghost, Real } from './Ghost';
import { itemName } from '../tools/todayCard';
import { haptic } from './haptics';
import { HoverPressable } from './hover';
import { Button, Help, Icon, Screen, SectionTitle, Text } from './kit';
import { PLAN_ICONS } from './planIcons';
import { useSwapSource } from './planSwapSource';
import { sheetClose } from './sheetClose';
import { sheetFooter } from './SheetScroll';
import { SHEET_PAD } from './TableSheet';
import { readable, space, type, usePaper, useTheme } from './theme';
import { useOpenOnce } from './useOpenOnce';
import { useSwapChoices } from './useSwapChoices';

/**
 * What a part of Today's plan can be swapped for (the `plan-swap` route), from Swap on its card: the same sort of
 * thing first, then the other ways to fill its place, with Skip for today under them. A tap puts it on the card,
 * where Start opens it.
 */
export function PlanSwapSheet({ slot }: { slot: SwapSlot }) {
  const router = useRouter();
  const paper = usePaper();
  const source = useSwapSource();
  const { current, groups, missing } = useSwapChoices(source, slot);
  // Guarded, since a second tap while the sheet closes would go back once more.
  const close = useOpenOnce((change?: () => void) => { change?.(); router.back(); });
  const pick = (item: PlanItem) => {
    haptic.select();
    close(source && current && item !== current ? () => { void swapPlanItem(source.day, current, item); } : undefined);
  };
  const name = source ? LANGUAGES[source.language].name : '';
  return (
    <Screen
      title="Swap for something else"
      largeTitle={false}
      toolbar={sheetClose(() => close())}
      {...sheetFooter(paper, source && current && !current.done
        ? <Button label="Skip for today" icon="forward.end" variant="secondary" onPress={() => close(() => { void skipPlanItem(source.day, current, true); })} />
        : null)}
    >
      {source && current && !groups ? <ChoicesSkeleton current={current} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingBottom: space.xl }}>
          {groups?.map((group) => <Choices key={group.name} group={group} onPick={pick} />)}
          <View style={{ paddingHorizontal: SHEET_PAD, paddingTop: space.m, gap: space.s }}>
            {!current ? <Help>This part of the plan has changed. Close this to see today's plan.</Help> : null}
            {missing.shelf ? <Help>Couldn't reach your server, so its texts and videos aren't listed.</Help> : null}
            {missing.playlists ? <Help>Couldn't list the videos of a playlist you follow. Try again later.</Help> : null}
            {current?.kind === 'read' || current?.kind === 'watch' ? <Help>{`Finishing any other ${name} text or video today checks this off too.`}</Help> : null}
          </View>
        </ScrollView>
      )}
    </Screen>
  );
}

/** The choices while they're asked for: what's on the card now is known, and is always the first. */
function ChoicesSkeleton({ current }: { current: PlanItem }) {
  const [now] = swapGroups([], current, itemName);
  const samples = (lengths: number[]) => lengths.map((n) => ({ item: { ...current, title: ghostWords(n), detail: ghostWords(18), minutes: 12 } }));
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingBottom: space.xl }}>
      <Ghost>
        <Real><Choices group={now} onPick={nothing} /></Real>
        {samples([22, 16]).map((choice, i) => <ChoiceRow key={i} heading="" choice={choice} onPress={nothing} />)}
        <Choices unread group={{ name: ghostWords(6), choices: samples([18, 26, 14]) }} onPick={nothing} />
      </Ghost>
    </ScrollView>
  );
}

function Choices({ group, unread, onPick }: { group: SwapGroup; /** Its name is only a sample. */ unread?: boolean; onPick: (item: PlanItem) => void }) {
  return (
    <View>
      <View style={{ paddingHorizontal: SHEET_PAD, paddingTop: space.s, paddingBottom: space.xs }}><SectionTitle unread={unread}>{group.name}</SectionTitle></View>
      {group.choices.map((choice, i) => <ChoiceRow key={i} heading={group.name} choice={choice} onPress={() => onPick(choice.item)} />)}
    </View>
  );
}

function ChoiceRow({ heading, choice: { item, started, waiting, current }, onPress }: { heading: string; choice: SwapGroup['choices'][number]; onPress: () => void }) {
  const c = useTheme();
  const title = titleUnder(heading, item.title);
  const note = current ? 'On the card now' : started ? 'You started this one' : undefined;
  // The one on the card says the minutes the plan counts for it, which can be its whole length.
  const left = started && !current ? ' left' : '';
  return (
    <HoverPressable
      onPress={onPress}
      disabled={waiting}
      accessibilityRole="button"
      accessibilityState={{ selected: !!current, busy: !!waiting }}
      accessibilityLabel={[title, item.detail, waiting ? null : `About ${item.minutes} minutes${left}`, note].filter(Boolean).join('. ')}
      accessibilityHint={waiting || current ? undefined : "Puts it on the card in today's plan"}
      style={({ pressed }) => ({ flexDirection: 'row', gap: space.m, paddingHorizontal: SHEET_PAD, paddingVertical: space.m, backgroundColor: current ? c.accentFill : pressed ? c.fill : 'transparent' })}
    >
      <Icon name={PLAN_ICONS[item.kind]} size={24} color={waiting ? c.textSecondary : c.text} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ ...type.body, fontWeight: '600', color: waiting ? c.textSecondary : c.text }}>{title}</Text>
        {item.detail ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{item.detail}</Text> : null}
        {note ? <Text style={{ ...type.footnote, fontWeight: '600', color: current ? c.accentInk : c.goodInk }}>{note}</Text> : null}
      </View>
      {waiting ? null : <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'], paddingTop: 2 }}>{`${item.minutes} min${left}`}</Text>}
    </HoverPressable>
  );
}
