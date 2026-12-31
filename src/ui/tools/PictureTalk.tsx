import React, { useMemo } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { friendRoles } from '../../reader/justTalk';
import { DRAWING_WIDTH, fitInTalk } from '../../reader/picture/fit';
import { HEIGHT, layOut, placesToTap, WIDTH, type Spot } from '../../reader/picture/layout';
import { drawingOf, drawnBy, type ChatPicture } from '../../reader/picture/picture';
import { THINGS, type ThingId } from '../../reader/picture/things';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { PictureView } from './PictureView';
import type { Pointing } from './usePointing';

/**
 * Over the lines of a conversation about a picture, where they stay while the lines scroll: the picture, and the
 * friend's drawing of it so far, with what their newest line drew falling into place. `keyboard` is how much of the
 * window the keyboard covers. A tap on a thing in the learner's picture picks it, to ask what it's called; not while `busy`.
 */
export function PictureTalk({ chat, picture, keyboard, pointing, busy }: { chat: Chat; picture: ChatPicture; keyboard: number; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { beside, widest } = fitInTalk({ width, height, textScale: fontScale, keyboard });
  const { name } = friendRoles(chat.language);
  const mine = useMemo(() => layOut(picture.things), [picture]);
  const { theirs, fresh } = useMemo(() => ({ theirs: layOut(drawingOf({ lines: chat.lines }), mine), fresh: new Set(drawnBy({ lines: chat.lines })) }), [chat.lines, mine]);

  const asked = chat.lines.some((l) => l.speaker === 'you' && l.about);

  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  const framed = { ...edge, borderWidth: hairline, borderRadius: radius.m, ...smooth } as const;
  const half = { flex: 1, maxWidth: widest, gap: space.xs } as const;
  const under = { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingLeft: space.s, paddingRight: space.m } as const;
  const caption = { ...type.footnote, fontWeight: '600', color: c.textSecondary, textAlign: 'center' } as const;
  // The same views either way, so nothing falls into place a second time when the keyboard comes up.
  return (
    <View style={[{ ...edge, borderBottomWidth: hairline }, beside ? { flexDirection: 'row', justifyContent: 'center', gap: space.m, padding: space.m } : null]}>
      <View style={beside ? half : null}>
        <View>
          <PictureView spots={mine} mine picked={pointing.thing} label="Your picture" style={beside ? framed : { ...edge, borderBottomWidth: hairline }} />
          {busy ? null : <Places spots={mine} name={name} pointing={pointing} />}
        </View>
        {beside ? <Text style={caption}>Your picture</Text> : null}
      </View>
      <View style={beside ? half : under}>
        <PictureView spots={theirs} mine={false} fresh={fresh} label={`${name}'s drawing`} style={beside ? framed : { ...framed, width: DRAWING_WIDTH }} />
        <View style={beside ? null : { flex: 1, gap: 2 }}>
          <Text style={beside ? caption : { ...type.headline, color: c.text }}>{`${name}'s drawing`}</Text>
          {beside ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${name} can't see your picture.${asked ? '' : " Tap a thing in it to ask what it's called."}`}</Text>}
        </View>
      </View>
    </View>
  );
}

/** What there is to tap over a picture: a place on each thing, a small one over the big one it's on. */
function Places({ spots, name, pointing }: { spots: readonly Spot[]; name: string; pointing: Pointing }) {
  const places = useMemo(() => placesToTap(spots), [spots]);
  const part = (n: number, of: number) => `${(n / of) * 100}%` as const;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {places.map(({ thing, box }) => (
        <Pressable
          key={thing}
          onPress={() => pointing.pick(thing)}
          accessibilityRole="button"
          accessibilityLabel={labelOf(thing)}
          accessibilityHint={`Shows only this to ${name}, to ask what it's called`}
          accessibilityState={{ selected: pointing.thing === thing }}
          style={{ position: 'absolute', left: part(box.x, WIDTH), top: part(box.y, HEIGHT), width: part(box.width, WIDTH), height: part(box.height, HEIGHT) }}
        />
      ))}
    </View>
  );
}

const labelOf = (thing: ThingId) => `The ${THINGS[thing].english}`;
