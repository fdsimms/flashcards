import React, { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { badgeAlone, drawingAlone, WORDS, PLATE } from '../../reader/picture/bar';
import { faceAlone } from '../../reader/picture/faces';
import { heardLabel, type Heard } from '../../reader/picture/meeting';
import { factDrawing, type Fact, type Meeting } from '../../reader/picture/strangers';
import { haptic } from '../haptics';
import { Tappable, Text } from '../kit';
import { Reveal } from '../motion';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';

const SIZE = 44;

/** Something the stranger understood of the learner: its drawing, or the word itself where there's none. */
export function HeardTile({ heard, fresh, picked, onPress }: { heard: Heard; fresh?: boolean; picked?: boolean; onPress?: () => void }) {
  const c = useTheme();
  const xml = useMemo(() => (heard.picture ? drawingAlone(heard.picture) : null), [heard.picture]);
  const tile = (
    <Tappable
      onPress={() => { haptic.select(); onPress?.(); }}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : 'text'}
      accessibilityLabel={heardLabel(heard)}
      style={{ minWidth: SIZE, maxWidth: 110, height: SIZE, borderRadius: radius.s, ...smooth, borderWidth: hairline, borderColor: picked ? c.accent : c.cards?.edge ?? c.border, backgroundColor: PLATE.full.paper, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}
    >
      {xml ? <SvgXml xml={xml} width={SIZE} height={SIZE} /> : <Text numberOfLines={2} maxFontSizeMultiplier={1.2} style={{ ...type.caption, fontWeight: '700', color: WORDS.full, textAlign: 'center', paddingHorizontal: space.xs }}>{heard.what}</Text>}
    </Tappable>
  );
  return fresh ? <Reveal rise={-10}>{tile}</Reveal> : tile;
}

/** One of the facts about the stranger by itself: its drawing, a pin for a place, or their face for their name. */
export function FactTile({ meeting, fact }: { meeting: Meeting; fact: Fact }) {
  const c = useTheme();
  const xml = useMemo(() => { const drawing = factDrawing(meeting, fact); return drawing ? drawingAlone(drawing) : fact === 'name' ? faceAlone(meeting.face) : badgeAlone('from'); }, [meeting, fact]);
  return (
    <View accessibilityElementsHidden style={{ width: SIZE, height: SIZE, borderRadius: radius.s, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, overflow: 'hidden' }}>
      <SvgXml xml={xml} width="100%" height="100%" />
    </View>
  );
}
