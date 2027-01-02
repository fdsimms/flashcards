import React, { useState } from 'react';
import { Keyboard, ScrollView, useWindowDimensions, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { PICKED_EDGE } from '../../reader/picture/bar';
import { linesOverKeyboard, menuFits } from '../../reader/picture/fit';
import { foodAlone } from '../../reader/picture/foodParts';
import { FOODS, isFood, type FoodId } from '../../reader/picture/foods';
import type { MenuItem } from '../../reader/picture/menu';
import { eveningOf, inGlass } from '../../reader/picture/meeting';
import { checkLine, foodLines, glassLines } from '../../reader/picture/orderLines';
import { guestAt, owes, priceTag, slipNote, wrongOn, type Guest } from '../../reader/picture/orders';
import type { Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { HoverPressable } from '../hover';
import { CloseButton, Text, TextButton } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { useParticle } from '../useParticle';
import { BarTray, tallest } from './BarTray';
import { ThingPicture } from './PictureView';
import { Question, type Asking } from './PointedRow';
import type { Pointing } from './usePointing';

/** Over the microphone at the bar, whatever has been tapped there: an empty bubble (BarTray.tsx), the menu, a dish on the table or somebody's glass. */
export function BarPointed({ chat, meeting, pointing, ...asking }: Asking & { chat: Chat; meeting: Meeting; pointing: Pointing }) {
  const { fact, tray, clear } = pointing;
  const thing = isFood(pointing.thing) ? pointing.thing : undefined;
  const at = { chat, meeting, onClose: clear, ...asking };
  if (fact) return <BarTray key={fact} fact={fact} {...at} />;
  if (tray === 'check') return <CheckTray {...at} />;
  const { tab } = eveningOf(chat, meeting), guest = tray ? undefined : guestAt(pointing.thing);
  if (guest) return <GlassTray key={guest} guest={guest} {...at} />;
  // A line that couldn't be sent comes back with what it pointed at, which can be on the menu.
  if (thing && !tray && tab.dishes.some((d) => d.id === thing)) return <DishTray key={thing} thing={thing} {...at} />;
  return tray || thing ? <MenuTray thing={thing} onPick={pointing.pick} {...at} /> : null;
}

type At = Asking & { chat: Chat; meeting: Meeting; onClose: () => void };

/** Whether what could be said is open. Where there's no room for that over the keyboard, asking for it puts the keyboard away, and typing folds it up. */
function useOpen(keyboard: number): { open: boolean; fits: boolean; toggle: () => void } {
  const [shown, setShown] = useState(false);
  const { height } = useWindowDimensions();
  const fits = !keyboard || linesOverKeyboard(height, keyboard), open = shown && fits;
  return { open, fits, toggle: () => { if (!fits) Keyboard.dismiss(); setShown(!open); } };
}

const POINTING = "You're pointing at this";

/** The menu, which has pictures and prices and no words: a tap points at one, and what could be said about it waits behind What can I say?. */
function MenuTray({ chat, meeting, thing, onPick, onClose, ...asking }: At & { thing?: FoodId; onPick: (id: FoodId) => void }) {
  const { open, fits, toggle } = useOpen(asking.keyboard);
  const { width, height, fontScale } = useWindowDimensions();
  const particle = useParticle(), { tab } = eveningOf(chat, meeting), items = meeting.menu ?? [];
  const lines = thing ? foodLines(chat.language, thing, tab, 'menu', particle) : owes(tab) ? [checkLine(chat.language, particle)] : [];
  const { across, scrolls } = menuFits({ width, height, textScale: fontScale, keyboard: asking.keyboard });
  const tiles = items.map((item) => <MenuTile key={item.id} item={item} meeting={meeting} picked={item.id === thing} across={scrolls ? undefined : across} onPress={() => onPick(item.id)} />);
  return (
    <Tray title={!thing || (fits && !open) ? 'Menu' : open ? undefined : POINTING} thing={open || !fits ? thing : undefined} says={lines.length > 0} open={open} onToggle={toggle} onClose={onClose}>
      {!fits ? null : open && lines.length ? <Lines lines={lines} {...asking} />
        : scrolls ? <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.m, paddingBottom: space.xs, paddingRight: space.m }}>{tiles}</ScrollView>
          : <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.xs, paddingBottom: space.xs, paddingRight: space.m }}>{tiles}</View>}
    </Tray>
  );
}

/** How big a picture on the menu is. */
const PICTURE = 54;

function MenuTile({ item: { id, price }, meeting, picked, across, onPress }: { item: MenuItem; meeting: Meeting; picked: boolean; across?: number; onPress: () => void }) {
  const c = useTheme();
  const tag = priceTag(price, meeting);
  return (
    <View style={{ width: across ? `${100 / across}%` : undefined, alignItems: 'center' }}>
      <HoverPressable hover="lift" onPress={onPress} accessibilityRole="button" accessibilityLabel={`${FOODS[id].english}, ${tag}`} accessibilityState={{ selected: picked }} style={{ alignItems: 'center' }}>
        <View style={{ padding: space.xs, borderRadius: radius.m, ...smooth, borderWidth: 2.5, borderColor: picked ? PICKED_EDGE : 'transparent' }}>
          <SvgXml xml={foodAlone(id)} width={PICTURE} height={PICTURE} />
        </View>
        <Text maxFontSizeMultiplier={1.5} style={{ ...type.footnote, color: c.textSecondary }}>{tag}</Text>
      </HoverPressable>
    </View>
  );
}

/** A dish on the table: what it should have been, if the waiter brought the wrong one, and what could be said about it. */
function DishTray({ chat, meeting, thing, onClose, ...asking }: At & { thing: FoodId }) {
  const { open, toggle } = useOpen(asking.keyboard);
  const { tab } = eveningOf(chat, meeting), wrong = wrongOn(tab);
  const lines = foodLines(chat.language, thing, tab, 'table', useParticle());
  return (
    <Tray title={wrong?.id === thing ? slipNote(wrong) : POINTING} thing={thing} says open={open} onToggle={toggle} onClose={onClose}>
      {open ? <Lines lines={lines} {...asking} /> : null}
    </Tray>
  );
}

/** Somebody's glass, theirs or the learner's own, and what could be said about it. */
function GlassTray({ chat, meeting, guest, onClose, ...asking }: At & { guest: Guest }) {
  const { open, toggle } = useOpen(asking.keyboard);
  const now = eveningOf(chat, meeting), lines = glassLines(chat.language, guest, now.tab, useParticle());
  return (
    <Tray title={POINTING} thing={inGlass(now, meeting, guest).food} says open={open} onToggle={toggle} onClose={onClose}>
      {open ? <Lines lines={lines} {...asking} /> : null}
    </Tray>
  );
}

/** How to ask for the check, from the line under the picture. */
function CheckTray({ chat, meeting: _meeting, onClose, ...asking }: At) {
  return <Tray title="Ask for the check" onClose={onClose}><Lines lines={[checkLine(chat.language, useParticle())]} {...asking} /></Tray>;
}

/** What they all are: a box over the microphone, with what it's about and What can I say? along its top. */
function Tray({ title, thing, says, open, onToggle, onClose, children }: { title?: string; thing?: FoodId; says?: boolean; open?: boolean; onToggle?: () => void; onClose: () => void; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth, paddingVertical: space.xs, paddingLeft: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        {thing ? <ThingPicture thing={{ food: thing }} /> : null}
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s }}>
          <Text accessibilityRole={title ? 'header' : undefined} accessibilityLiveRegion="polite" style={{ ...type.callout, fontWeight: '600', color: c.text, flexGrow: 1, flexShrink: 1 }}>{title}</Text>
          {says ? <TextButton small label="What can I say?" chevron={open ? 'up' : 'down'} accessibilityState={{ expanded: open }} onPress={onToggle!} /> : null}
        </View>
        <CloseButton label="Close" onPress={onClose} />
      </View>
      {children}
    </View>
  );
}

function Lines({ lines, ...asking }: Asking & { lines: readonly { line: string; english: string }[] }) {
  const c = useTheme();
  const { height } = useWindowDimensions();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: tallest(height, asking.keyboard), marginTop: space.xs }} contentContainerStyle={{ paddingRight: space.s }}>
      {lines.map(({ line, english }) => (
        <View key={line} style={{ borderTopWidth: hairline, borderTopColor: c.cards?.edge ?? c.border, flexDirection: 'row', paddingVertical: space.xs }}>
          <Question small question={line} english={english === line ? undefined : english} {...asking} />
        </View>
      ))}
    </ScrollView>
  );
}
