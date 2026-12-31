import React, { useMemo } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { friendRoles } from '../../reader/justTalk';
import { fitInTalk } from '../../reader/picture/fit';
import { layOut } from '../../reader/picture/layout';
import { PLACE_WORDS, roomNow, stillToCarry, wordsUsed, type MovingDay } from '../../reader/picture/moving';
import { drawnBy, type Placed } from '../../reader/picture/picture';
import { THINGS } from '../../reader/picture/things';
import type { Chat } from '../../reader/situations';
import { Icon, Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { Places } from './PicturePlaces';
import { PictureView, ThingPicture } from './PictureView';
import type { Pointing } from './usePointing';

/** What's still to go in, across: four in a row, which fit on the narrowest phone, or two by two and smaller beside the room there. */
const WAITING = 54, WAITING_SMALL = 40;
/** What a thing's outline adds around it. */
const OUTLINE = 4;
const across = (n: number, size: number) => n * (size + OUTLINE * 2) + (n - 1) * space.xs;
/** Less height than this, with the keyboard up, has room for the pictures and nothing else. */
const SHORT = 400;

/**
 * Over the lines of Moving day, where it stays while they scroll: the room, with what the newest line put there falling into
 * place, and under it everything still to go in and the place words to use. They're all in view, so saying which is next takes
 * its name (the owner, 31 December 2026: with one held up and "Where does this go?", the noun never had to be said). A tap on
 * one, or on a thing in the room, points at it, to ask what it's called; not while `busy`.
 */
export function MovingTalk({ chat, day, keyboard, pointing, busy }: { chat: Chat; day: MovingDay; keyboard: number; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { beside, widest } = fitInTalk({ width, height, textScale: fontScale, keyboard });
  const { name } = friendRoles(chat.language);
  const { spots, fresh, left, used } = useMemo(() => {
    const lines = { lines: chat.lines }, room = roomNow(lines, day);
    // What's in the room already keeps its place as more is carried in.
    return { spots: layOut(room, layOut(day.things)), fresh: new Set(drawnBy(lines)), left: stillToCarry(room, day), used: wordsUsed(lines) };
  }, [chat.lines, day]);
  const four = !beside || Math.min(widest, width / 2 - space.xl) >= across(4, WAITING);
  const short = height - keyboard < SHORT;
  const words = short ? [] : left.length ? PLACE_WORDS : PLACE_WORDS.filter((w) => used.has(w));
  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  const hint = `Points at this, to ask ${name} what it's called`;
  const uses = words.length ? (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s, rowGap: space.xs }}>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{left.length ? 'Use each of these:' : 'Place words you used:'}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {words.map((word) => <PlaceWord key={word} word={word} used={used.has(word)} />)}
      </View>
    </View>
  ) : null;
  return (
    <View style={{ ...edge, borderBottomWidth: hairline, ...(beside ? { alignItems: 'center', gap: space.s, padding: space.m } : null) }}>
      <View style={beside ? { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.m, alignSelf: 'stretch' } : null}>
        <View style={beside ? { flex: 1, maxWidth: widest } : null}>
          <PictureView spots={spots} mine fresh={fresh} picked={pointing.thing} label="Your room" style={beside ? { ...edge, borderWidth: hairline, borderRadius: radius.m, ...smooth } : { ...edge, borderBottomWidth: hairline }} />
          {busy ? null : <Places spots={spots} hint={hint} pointing={pointing} />}
        </View>
        <View style={[{ gap: space.s }, beside ? { flex: 1, maxWidth: widest } : { paddingVertical: space.m, paddingHorizontal: space.l }]}>
          {short && left.length ? null : <Text style={{ ...(beside ? type.subhead : type.headline), fontWeight: '600', color: c.text }}>{left.length ? 'What goes where?' : 'Everything is in'}</Text>}
          {left.length ? (
            // Drawn in line with the heading, their outlines outside it.
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, marginLeft: -OUTLINE, maxWidth: four ? undefined : across(2, WAITING_SMALL) }}>
              {left.map((thing) => <Waiting key={thing.thing} thing={thing} size={four ? WAITING : WAITING_SMALL} hint={hint} pointing={pointing} busy={busy} />)}
            </View>
          ) : null}
          {beside ? null : uses}
        </View>
      </View>
      {beside ? uses : null}
    </View>
  );
}

/** One thing still to go in. A tap points at it. */
function Waiting({ thing, size, hint, pointing, busy }: { thing: Placed; size: number; hint: string; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const picked = pointing.thing === thing.thing;
  return (
    <Pressable
      disabled={busy}
      onPress={() => pointing.pick(thing.thing)}
      accessibilityRole="button"
      accessibilityLabel={`${THINGS[thing.thing].english}, still to go in`}
      accessibilityHint={hint}
      accessibilityState={{ selected: picked, disabled: busy }}
      style={{ borderWidth: OUTLINE / 2, borderColor: picked ? c.accent : 'transparent', borderRadius: radius.m, ...smooth, padding: OUTLINE / 2 }}
    >
      <ThingPicture thing={thing} size={size} />
    </Pressable>
  );
}

/** A place word to use, checked once it has been. */
function PlaceWord({ word, used }: { word: string; used: boolean }) {
  const c = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${word}, ${used ? 'used' : 'not used'}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, borderWidth: hairline, borderColor: used ? 'transparent' : c.cards?.edge ?? c.border, backgroundColor: used ? c.accentFill : undefined, borderRadius: radius.pill, ...smooth, paddingHorizontal: space.s, paddingVertical: 2 }}
    >
      {used ? <Icon name="checkmark" size={11} color={c.accentInk} weight="semibold" /> : null}
      <Text style={{ ...type.footnote, fontWeight: used ? '600' : '400', color: used ? c.accentInk : c.text }}>{word}</Text>
    </View>
  );
}
