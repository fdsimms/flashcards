import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { friendRoles } from '../../reader/justTalk';
import { DRAWING_WIDTH, fitInTalk } from '../../reader/picture/fit';
import { layOut } from '../../reader/picture/layout';
import { drawingOf, drawnBy, parted, type ToldPicture } from '../../reader/picture/picture';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { Places } from './PicturePlaces';
import { PictureView } from './PictureView';
import { Waiting, waitingTitle } from './PictureWaiting';
import type { Pointing } from './usePointing';

/**
 * Over the lines of a conversation about a picture, where they stay while the lines scroll: the picture, and the
 * friend's drawing of it so far, with what their newest line drew falling into place. What they've been told of without its
 * place waits beside it (the owner's choice, 2 January 2027, over at the edge of their paper and in their question).
 * `keyboard` is how much of the window the keyboard covers. A tap on a thing in the learner's picture picks it, to ask what
 * it's called; not while `busy`.
 */
export function PictureTalk({ chat, picture, keyboard, pointing, busy }: { chat: Chat; picture: ToldPicture; keyboard: number; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { beside, widest } = fitInTalk({ width, height, textScale: fontScale, keyboard });
  const { name } = friendRoles(chat.language);
  const mine = useMemo(() => layOut(picture.things), [picture]);
  const { theirs, waiting, fresh } = useMemo(() => {
    const drawing = drawingOf({ lines: chat.lines }, picture), { inside, waiting } = parted(drawing);
    return { theirs: layOut(inside, mine), waiting, fresh: new Set(drawnBy({ lines: chat.lines }, drawing)) };
  }, [chat.lines, mine, picture]);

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
          {busy ? null : <Places spots={mine} hint={`Shows only this to ${name}, to ask what it's called`} pointing={pointing} />}
        </View>
        {beside ? <Text style={caption}>Your picture</Text> : null}
      </View>
      <View style={beside ? half : under}>
        <PictureView spots={theirs} mine={false} fresh={fresh} label={`${name}'s drawing`} style={beside ? framed : { ...framed, width: DRAWING_WIDTH }} />
        <View style={beside ? null : { flex: 1, gap: 2 }}>
          <Text style={beside ? caption : { ...type.headline, color: c.text }}>{waiting.length ? waitingTitle(waiting) : `${name}'s drawing`}</Text>
          {waiting.length ? <Waiting waiting={waiting} name={name} small={beside} /> : beside ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${name} can't see your picture.${asked ? '' : " Tap a thing in it to ask what it's called."}`}</Text>}
        </View>
      </View>
    </View>
  );
}
