import React, { useMemo } from 'react';
import { useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { cutOut, PAPER_EDGE, SHAPES_BOX, SIGN_BOX, SIGNS, type Picture, type Shape, type Sign } from '../core/noteIcon';

/**
 * How large a picture is. `sign` is how wide the arrow or tag under a verb's or an adjective's is, which leaves the
 * drawing on it about the size of the others.
 */
const SIZES = {
  /** A new note's, to be checked before it's saved. */
  check: { drawing: 160, sign: 220 },
  /** What a card asks. */
  front: { drawing: 160, sign: 220 },
  /** With the answer. */
  answer: { drawing: 128, sign: 176 },
  /** One of several, side by side: two fit across a card, arrow or tag and all. */
  several: { drawing: 120, sign: 140 },
  /** In the note editor's list of fields. */
  field: { drawing: 80, sign: 104 },
  /** In a list. */
  row: { drawing: 72, sign: 90 },
  /** On the line above an answer that says what was asked. */
  small: { drawing: 52, sign: 66 },
} as const;

/** Around a drawing, for the edge it has on a dark card. */
const ROOM = 5;

/**
 * A note's picture on a card (core/noteIcon.ts), centered. `label` is what VoiceOver says for it, since a picture has no words of its own, with what its arrow or
 * tag means after it. `box` is a frame to put it in, which one with an arrow or a tag doesn't need: that is its frame.
 */
export function NoteIcon({ picture, size = 'answer', label, box }: { picture: Picture; size?: keyof typeof SIZES; label: string; box?: StyleProp<ViewStyle> }) {
  const { sign, shapes } = picture;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={sign ? `${label}, ${SIGNS[sign].said}` : label} style={[{ alignItems: 'center', justifyContent: 'center' }, sign ? null : box]}>
      {sign ? <Signed sign={sign} shapes={shapes} width={SIZES[size].sign} /> : <Drawing shapes={shapes} size={SIZES[size].drawing} />}
    </View>
  );
}

const shapeOf = (s: Shape, key: React.Key) => <Path key={key} d={s.d} fill={s.fill ?? 'none'} stroke={s.line?.color} strokeWidth={s.line?.width} strokeLinecap="round" strokeLinejoin="round" />;

/** A drawing in its own colors. In dark mode it's cut out of paper, like a sticker: its ink outline would be lost on a dark card. */
function Drawing({ shapes, size }: { shapes: readonly Shape[]; size: number }) {
  const dark = useColorScheme() === 'dark';
  const paper = useMemo(() => (dark ? cutOut(shapes) : []), [dark, shapes]);
  return (
    <Svg width={size} height={size} viewBox={`${-ROOM} ${-ROOM} ${SHAPES_BOX + 2 * ROOM} ${SHAPES_BOX + 2 * ROOM}`}>
      {paper.map((p) => <Path key={`paper ${p.filled} ${p.width}`} d={p.d} fill={p.filled ? PAPER_EDGE : 'none'} stroke={PAPER_EDGE} strokeWidth={p.width} strokeLinecap="round" strokeLinejoin="round" />)}
      {shapes.map(shapeOf)}
    </Svg>
  );
}

/** A drawing on its arrow or tag, which is as light in dark mode, so the drawing needs no edge there. */
function Signed({ sign, shapes, width }: { sign: Sign; shapes: readonly Shape[]; width: number }) {
  const [, , w, h] = SIGN_BOX;
  return (
    <Svg width={width} height={(width * h) / w} viewBox={SIGN_BOX.join(' ')}>
      {shapeOf(SIGNS[sign].shape, 'sign')}
      {shapes.map(shapeOf)}
    </Svg>
  );
}
