import React, { useMemo } from 'react';
import { useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './kit';
import Svg, { Path } from 'react-native-svg';
import { cutOut, PAPER_EDGE, PICTURE_BOX, SHAPES_BOX, SIGN_BOX, SIGNS, type Picture, type Shape, type Sign } from '../core/noteIcon';
import { useTheme } from './theme';

/**
 * How large a picture is: a drawing in color has more in it than an emoji or a line drawing, so it's given more room.
 * `sign` is how wide the arrow or tag under a verb's or an adjective's is, which leaves the drawing on it about the size of the others.
 */
const SIZES = {
  /** A new note's, to be checked before it's saved. */
  check: { color: 160, sign: 220, plain: 150 },
  /** What a card asks. */
  front: { color: 160, sign: 220, plain: 64 },
  /** With the answer. */
  answer: { color: 128, sign: 176, plain: 64 },
  /** In the note editor's list of fields. */
  field: { color: 80, sign: 104, plain: 64 },
  /** In a list. */
  row: { color: 72, sign: 90, plain: 54 },
  /** On the line above an answer that says what was asked. */
  small: { color: 52, sign: 66, plain: 32 },
} as const;

/** Around a drawing, for the edge it has on a dark card. */
const ROOM = 5;

/**
 * A note's picture on a card (core/noteIcon.ts): its drawing, its emoji, or its line drawing in the text color,
 * centered. `label` is what VoiceOver says for it, since a picture has no words of its own, with what its arrow or
 * tag means after it. `box` is a frame to put it in, which one with an arrow or a tag doesn't need: that is its frame.
 */
export function NoteIcon({ picture, size = 'answer', label, box }: { picture: Picture; size?: keyof typeof SIZES; label: string; box?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const sign = 'shapes' in picture ? picture.sign : undefined;
  const px = SIZES[size][sign ? 'sign' : 'shapes' in picture ? 'color' : 'plain'];
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={sign ? `${label}, ${SIGNS[sign].said}` : label} style={[{ alignItems: 'center', justifyContent: 'center' }, sign ? null : box]}>
      {'shapes' in picture ? sign ? <Signed sign={sign} shapes={picture.shapes} width={px} /> : <Drawing shapes={picture.shapes} size={px} /> : 'emoji' in picture ? (
        <Text allowFontScaling={false} style={{ fontSize: px * 0.85, lineHeight: px }}>{picture.emoji}</Text>
      ) : (
        <Svg width={px} height={px} viewBox={`0 0 ${PICTURE_BOX} ${PICTURE_BOX}`}>
          {picture.paths.map((d, i) => <Path key={i} d={d} stroke={c.text} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
        </Svg>
      )}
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
