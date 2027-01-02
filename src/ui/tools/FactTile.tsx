import React, { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { badgeAlone, drawingAlone } from '../../reader/picture/bar';
import { faceAlone } from '../../reader/picture/faces';
import { factDrawing, type Fact, type Meeting } from '../../reader/picture/strangers';
import { hairline, radius, smooth, useTheme } from '../theme';

export const TILE = 44;

/** A small square beside a line of words, with whatever is drawn or put in it. */
export function Tile({ xml, children }: { xml?: string | null; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View accessibilityElementsHidden style={{ width: TILE, height: TILE, borderRadius: radius.s, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, backgroundColor: c.surface, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
      {xml ? <SvgXml xml={xml} width="100%" height="100%" /> : children}
    </View>
  );
}

/** One of the facts about the stranger by itself: its drawing, a pin for a place, or their face for their name. */
export function FactTile({ meeting, fact }: { meeting: Meeting; fact: Fact }) {
  const xml = useMemo(() => { const drawing = factDrawing(meeting, fact); return drawing ? drawingAlone(drawing) : fact === 'name' ? faceAlone(meeting.face) : badgeAlone('from'); }, [meeting, fact]);
  return <Tile xml={xml} />;
}
