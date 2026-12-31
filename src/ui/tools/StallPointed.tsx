import React, { useState } from 'react';
import { Keyboard, ScrollView, useWindowDimensions, View } from 'react-native';
import { linesOverKeyboard } from '../../reader/picture/fit';
import { saleNow, seenAt, type Selling } from '../../reader/picture/selling';
import { whatToSay } from '../../reader/picture/stallLines';
import type { StallPoint } from '../../reader/picture/stalls';
import type { Chat } from '../../reader/situations';
import { CloseButton, Text, TextButton } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { useParticle } from '../useParticle';
import { ThingPicture } from './PictureView';
import { Question, type Asking } from './PointedRow';

/** How much of the window the lines take at most, the rest a scroll away, so the stall and the line under it stay in view. With the keyboard up there's room for about one. */
const TALLEST = 0.2, TALLEST_TYPING = 76;

/**
 * Over the microphone while something at a stall is pointed at: the thing, and what could be said about it, which waits
 * behind What can I say? since saying it is the learner's to try first. Every line says "this", as people do.
 */
export function StallPointed({ chat, shop, point, onClose, ...asking }: Asking & { chat: Chat; shop: Selling; point: StallPoint; onClose: () => void }) {
  const c = useTheme();
  const sale = saleNow(chat, shop), seen = seenAt(sale, shop.stall, point);
  const lines = whatToSay(chat.language, seen, sale, useParticle());
  const [shown, setShown] = useState(false);
  const { height } = useWindowDimensions();
  // Where they don't fit over the keyboard, asking for them puts it away, and typing puts them away.
  const fits = !asking.keyboard || linesOverKeyboard(height, asking.keyboard), open = shown && fits;
  const toggle = () => { if (!fits) Keyboard.dismiss(); setShown(!open); };
  return (
    <View style={{ backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth, paddingVertical: space.xs, paddingLeft: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <ThingPicture thing={seen} />
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s }}>
          <Text accessibilityLiveRegion="polite" style={{ ...type.callout, fontWeight: '600', color: c.text, flexGrow: 1, flexShrink: 1 }}>{"You're pointing at this"}</Text>
          <TextButton small label="What can I say?" chevron={open ? 'up' : 'down'} accessibilityState={{ expanded: open }} onPress={toggle} />
        </View>
        <CloseButton label="Stop pointing" onPress={onClose} />
      </View>
      {open ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: asking.keyboard ? TALLEST_TYPING : height * TALLEST, marginTop: space.xs }} contentContainerStyle={{ paddingRight: space.s }}>
          {lines.map(({ line, english }, i) => (
            <View key={line} style={{ flexDirection: 'row', borderTopWidth: hairline, borderTopColor: i ? c.cards?.edge ?? c.border : 'transparent', paddingVertical: space.xs }}>
              <Question small question={line} english={english === line ? undefined : english} {...asking} />
            </View>
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}
