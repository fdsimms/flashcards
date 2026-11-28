import React, { useRef, useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { extendStroke, strokePath, type Stroke } from '../tools/ink';
import { TextButton } from './kit';
import { lift, radius, smooth, space, useTheme } from './theme';
import { Ink } from './tools/InkPad';

/** The pen's width on the card, in points. */
const PEN_WIDTH = 5;

/**
 * Review's whiteboard, as AnkiMobile's (Whiteboard in Review's menu): a clear layer over the card that a
 * finger writes on, to try a word from memory and then compare it with the answer. While it's up it
 * takes every touch on the card, so a stroke is never read as a tap, a scroll or a swipe (Review turns
 * the swipe off meanwhile). Undo takes back a stroke, Clear wipes it, Done puts it away. Review keeps
 * the strokes while the answer shows and clears them for the next card.
 */
export function Whiteboard({ strokes, onChange, onDone }: { strokes: Stroke[]; onChange: (strokes: Stroke[]) => void; onDone: () => void }) {
  const c = useTheme();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const drawing = useRef<Stroke | null>(null);
  const [current, setCurrent] = useState<Stroke | null>(null);
  const at = (e: GestureResponderEvent) => ({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
  const end = () => {
    const stroke = drawing.current;
    drawing.current = null;
    setCurrent(null);
    if (stroke?.length) onChange([...strokes, stroke]);
  };
  return (
    <View
      style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}
      onLayout={(e) => setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
    >
      <View
        accessible
        accessibilityLabel="Whiteboard"
        accessibilityHint="Write with a finger. This needs VoiceOver turned off."
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => { drawing.current = [at(e)]; setCurrent(drawing.current); }}
        onResponderMove={(e) => {
          if (!drawing.current) return;
          const next = extendStroke(drawing.current, at(e));
          if (next !== drawing.current) { drawing.current = next; setCurrent(next); }
        }}
        onResponderRelease={end}
        onResponderTerminate={end}
        style={{ flex: 1 }}
      >
        <Svg pointerEvents="none" width={size.width} height={size.height}>
          <Ink strokes={strokes} color={c.accent} width={PEN_WIDTH} />
          {current ? <Path d={strokePath(current)} stroke={c.accent} strokeWidth={PEN_WIDTH} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
        </Svg>
      </View>
      <View style={{ position: 'absolute', top: space.s, right: space.s, flexDirection: 'row', gap: space.xs, paddingHorizontal: space.xs, borderRadius: radius.m, ...smooth, backgroundColor: c.raised, borderWidth: 1, borderColor: c.raisedEdge, ...lift(c, 'high') }}>
        <TextButton label="Undo" accessibilityLabel="Undo the last stroke" disabled={!strokes.length} onPress={() => onChange(strokes.slice(0, -1))} />
        <TextButton label="Clear" accessibilityLabel="Clear the whiteboard" disabled={!strokes.length} onPress={() => onChange([])} />
        <TextButton label="Done" accessibilityLabel="Put the whiteboard away" onPress={onDone} />
      </View>
    </View>
  );
}
