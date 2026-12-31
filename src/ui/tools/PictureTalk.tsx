import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { friendRoles } from '../../reader/justTalk';
import { DRAWING_WIDTH, fitInTalk } from '../../reader/picture/fit';
import { layOut } from '../../reader/picture/layout';
import { drawingOf, drawnBy, type ChatPicture } from '../../reader/picture/picture';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { PictureView } from './PictureView';

/**
 * Over the lines of a conversation about a picture, where they stay while the lines scroll: the picture, and the
 * friend's drawing of it so far, with what their newest line drew falling into place. `keyboard` is how much of the
 * window the keyboard covers.
 */
export function PictureTalk({ chat, picture, keyboard }: { chat: Chat; picture: ChatPicture; keyboard: number }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { beside, widest } = fitInTalk({ width, height, textScale: fontScale, keyboard });
  const { name } = friendRoles(chat.language);
  const mine = useMemo(() => layOut(picture.things), [picture]);
  const { theirs, fresh } = useMemo(() => ({ theirs: layOut(drawingOf({ lines: chat.lines }), mine), fresh: new Set(drawnBy({ lines: chat.lines })) }), [chat.lines, mine]);

  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  const framed = { ...edge, borderWidth: hairline, borderRadius: radius.m, ...smooth } as const;
  const half = { flex: 1, maxWidth: widest, gap: space.xs } as const;
  const under = { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingLeft: space.s, paddingRight: space.m } as const;
  const caption = { ...type.footnote, fontWeight: '600', color: c.textSecondary, textAlign: 'center' } as const;
  // The same views either way, so nothing falls into place a second time when the keyboard comes up.
  return (
    <View style={[{ ...edge, borderBottomWidth: hairline }, beside ? { flexDirection: 'row', justifyContent: 'center', gap: space.m, padding: space.m } : null]}>
      <View style={beside ? half : null}>
        <PictureView spots={mine} mine label="Your picture" style={beside ? framed : { ...edge, borderBottomWidth: hairline }} />
        {beside ? <Text style={caption}>Your picture</Text> : null}
      </View>
      <View style={beside ? half : under}>
        <PictureView spots={theirs} mine={false} fresh={fresh} label={`${name}'s drawing`} style={beside ? framed : { ...framed, width: DRAWING_WIDTH }} />
        <View style={beside ? null : { flex: 1, gap: 2 }}>
          <Text style={beside ? caption : { ...type.headline, color: c.text }}>{`${name}'s drawing`}</Text>
          {beside ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${name} can't see your picture.`}</Text>}
        </View>
      </View>
    </View>
  );
}
