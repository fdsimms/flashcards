import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import type { Chat } from '../../reader/situations';
import { triesOf, tryShown, withLooked, withTriesHidden, type Try, type TryId } from '../../reader/trying';
import { haptic } from '../haptics';
import { CloseButton, Icon, Tappable, Text, TextButton } from '../kit';
import { Pop, Reveal } from '../motion';
import { PlayDot } from '../PlayCircle';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { useSoundingButton } from '../useSoundingButton';
import { tallest } from './BarTray';
import type { Asking } from './PointedRow';

/** How long one that's been said stays, checked off, before the next takes its place. */
const CHECKED_MS = 2200;
/** With the keyboard up, the least height there has to be over it, at the usual text size, for their line to still be seen above this. */
const ROOM_TO_TYPE = 440;

/**
 * Over the microphone while there's something to try to say (src/reader/trying.ts): one line at a time, in English only, and
 * how to say it behind Show. It's checked off as soon as the learner's line has it right, whatever else that line says, and
 * the next one takes its place. A tap opens them all. (The owner's choice from a mock, 2 January 2027, over a button saying
 * how many there are that opens the list.) `away`: something else has its place for now.
 */
export function TryToSay({ chat, onChange, away, ...asking }: Asking & { chat: Chat; onChange: (to: (chat: Chat) => Chat) => void; away: boolean }) {
  const c = useTheme();
  const { height, fontScale } = useWindowDimensions();
  const [open, setOpen] = useState(false);
  const tries = triesOf(chat);
  const just = useJustSaid(tries);
  const shown = tryShown(tries, just);
  const { keyboard } = asking;
  const noRoom = !!keyboard && (!!chat.picture || height - keyboard < ROOM_TO_TYPE * Math.max(1, fontScale));
  if (chat.triesHidden || away || noRoom || (!shown && !open) || !tries.length) return null;
  const show = (id: TryId) => () => onChange((now) => withLooked(now, id));
  const box = { backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth, paddingLeft: space.m } as const;
  if (open && !keyboard) {
    return (
      <View style={{ ...box, paddingVertical: space.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {/* The button goes under the words where there's no room beside them. */}
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s }}>
            <Text accessibilityRole="header" style={{ ...type.callout, fontWeight: '600', color: c.text, flexGrow: 1 }}>Try to say</Text>
            <TextButton small label="Hide until next time" onPress={() => { setOpen(false); onChange(withTriesHidden); }} />
          </View>
          <CloseButton label="Close" onPress={() => setOpen(false)} />
        </View>
        <ScrollView style={{ maxHeight: tallest(height, 0) }} contentContainerStyle={{ paddingRight: space.s }}>
          {tries.map((one) => (
            <View key={one.id} style={{ borderTopWidth: hairline, borderTopColor: c.cards?.edge ?? c.border, paddingVertical: space.s }}>
              <OneToSay one={one} onShow={show(one.id)} {...asking} />
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }
  if (!shown) return null;
  const { one, number } = shown;
  return (
    <Reveal key={one.id} style={{ ...box, paddingVertical: space.s, paddingRight: space.s }}>
      <OneToSay one={one} over={tries.length > 1 ? `Try to say (${number} of ${tries.length})` : 'Try to say'} onOpen={keyboard ? undefined : () => { haptic.select(); setOpen(true); }} onShow={show(one.id)} {...asking} />
    </Reveal>
  );
}

/** One of them: what it says, then Show, how it's said once that's tapped, or a check once the learner has said it. `over`: written above it on the line over the microphone, which opens the list. */
function OneToSay({ one, over, onOpen, onShow, look, lang, onPlay }: Asking & { one: Try; over?: string; onOpen?: () => void; onShow: () => void }) {
  const c = useTheme();
  const { playing, loading, tap } = useSoundingButton();
  const { english, text, said, looked } = one;
  const size = Math.max(type.callout.fontSize, look.fontSize * 0.8);
  const words = (
    <>
      {over ? <Text style={{ ...type.caption, color: c.textSecondary }}>{over}</Text> : null}
      <Text style={{ ...type.callout, color: said ? c.textSecondary : c.text }}>{english}</Text>
      {looked || (said && !over) ? <Text accessibilityLanguage={lang} style={{ ...look, fontSize: size, lineHeight: size * (look.lineHeight / look.fontSize), color: said ? c.textSecondary : c.text }}>{text}</Text> : null}
    </>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: MIN_TAP }}>
      {onOpen ? (
        <Tappable onPress={onOpen} accessibilityRole="button" accessibilityLabel={`${over}: ${english}${said ? '. Said' : ''}`} accessibilityHint="Opens everything to try to say" scaleTo={0.99} style={{ flex: 1 }}>{words}</Tappable>
      ) : <View style={{ flex: 1 }}>{words}</View>}
      {said ? (
        <Pop from={0.5} style={{ width: MIN_TAP, alignItems: 'center' }}>
          <View accessible accessibilityLabel="Said" accessibilityLiveRegion="polite"><Icon name="checkmark" size={20} color={c.goodInk} weight="bold" /></View>
        </Pop>
      ) : looked ? (
        <PlayDot label={`Play how to say: ${english}`} playing={playing} loading={loading} onPress={() => tap(() => onPlay(text))} />
      ) : <TextButton small label="Show" accessibilityLabel={`Show how to say: ${english}`} onPress={onShow} />}
    </View>
  );
}

/** The one that has just been said, for as long as its check stays. Going back to before a line takes its checks away without this. */
function useJustSaid(tries: readonly Try[]): TryId | null {
  const [just, setJust] = useState<TryId | null>(null);
  const said = tries.filter((t) => t.said).map((t) => t.id);
  const before = useRef(said);
  const key = said.join(',');
  useEffect(() => {
    const fresh = said.find((id) => !before.current.includes(id));
    before.current = said;
    if (fresh === undefined) return;
    setJust(fresh);
    haptic.right();
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (just === null) return undefined;
    const timer = setTimeout(() => setJust(null), CHECKED_MS);
    return () => clearTimeout(timer);
  }, [just]);
  return just;
}
