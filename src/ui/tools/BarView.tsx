import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { BAR_HEIGHT, BAR_WIDTH, barBehind, barBubbles, barSvg, BUBBLE_BOX, BUBBLE_ROOM, BUBBLES, LAYOUT, NEW_TAG, PICKED_EDGE, PLATE, PLATE_ROOM, placeSizes, WORDS, wordSize, type BubbleId, type Spot } from '../../reader/picture/bar';
import { BAR_SHAPE } from '../../reader/picture/fit';
import { bubblesOf, bubbleWords, inGlass, LABELS, lineLabel, waysLabel, type Evening } from '../../reader/picture/meeting';
import { tableOn } from '../../reader/picture/orders';
import type { Mood } from '../../reader/picture/people';
import { barOf, type Fact, type Meeting } from '../../reader/picture/strangers';
import { Text } from '../kit';
import { radius, type } from '../theme';
import { TableSpots, TableThings, type TableTaps } from './BarTable';
import { Falling, Layer } from './PictureView';

const NONE: readonly Fact[] = [], NOTHING: readonly Spot[] = [];
/** Narrower than this, on a row of the list, the words in the bubbles couldn't be read. */
const READABLE = 180;

/**
 * The bar and who is at it (src/reader/picture/bar.ts), as wide as what it's in: a bubble for each thing there is to find
 * out, filled as it is, a plate for the name, and what's been ordered. With `onPick`, a tap on an empty one picks it, or on a full one that was `told` in a line, and with
 * `taps` the menu, the dishes and the glasses take one too (BarTable.tsx). What's in `fresh`, and what's just been `put` on the table, falls
 * into place. `label` is what VoiceOver says of it; without one it's only an example, and is passed over.
 */
export function BarView({ meeting: m, now, mood, fresh = NONE, put = NOTHING, told = NONE, picked, onPick, taps, label, style }: {
  meeting: Meeting;
  now: Evening;
  mood: Mood;
  fresh?: readonly Fact[];
  put?: readonly Spot[];
  told?: readonly Fact[];
  picked?: Fact;
  onPick?: (fact: Fact) => void;
  taps?: TableTaps;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const [width, setWidth] = useState(0);
  const px = width / BAR_WIDTH;
  const bar = useMemo(() => barOf(m, tableOn(now.tab)), [m, now.tab]);
  const behind = useMemo(() => barSvg(barBehind(bar, mood)), [bar, mood]);
  const full = useMemo(() => bubblesOf(now, m), [now, m]);
  const falling = BUBBLES.filter((id) => fresh.includes(id)), still = BUBBLES.filter((id) => !fresh.includes(id));
  const over = (ids: readonly BubbleId[]) => barSvg(barBubbles(full, BUBBLES.find((id) => id === picked), ids));
  const words = (id: BubbleId) => (width < READABLE ? null : <Words key={id} id={id} place={full[id] && bubbleWords(m, id)} empty={!full[id]} isNew={full[id]?.isNew} px={px} />);
  const labelOf = (fact: Fact, open: boolean) => (open ? waysLabel(fact, m) : lineLabel(fact, m));
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[{ width: '100%', aspectRatio: BAR_SHAPE, overflow: 'hidden' }, style]}>
      <View accessible={!!label} accessibilityElementsHidden={!label} accessibilityRole="image" accessibilityLabel={label} style={StyleSheet.absoluteFill}>
        <Layer xml={behind} />
        <TableThings bar={bar} fresh={put} picked={taps?.picked} />
        {still.length ? <Layer xml={over(still)} /> : null}
        {still.map(words)}
        {falling.length ? <Falling key={falling.join(' ')} xml={over(falling)}>{falling.map(words)}</Falling> : null}
      </View>
      {width < READABLE ? null : (
        <Plate name={now.known.has('name') ? m.spelled : undefined} at={LAYOUT.plate} px={px} picked={picked === 'name'} label={(open) => labelOf('name', open)} onPress={onPick && (() => onPick('name'))} told={told.includes('name')} />
      )}
      {onPick ? BUBBLES.filter((id) => !full[id] || told.includes(id)).map((id) => {
        const [x, y] = LAYOUT.bubbles[id], w = BUBBLE_BOX.width * LAYOUT.scale, h = BUBBLE_BOX.height * LAYOUT.scale;
        return (
          <Pressable
            key={id}
            onPress={() => onPick(id)}
            accessibilityRole="button"
            accessibilityLabel={labelOf(id, !full[id])}
            accessibilityState={{ expanded: picked === id }}
            style={{ position: 'absolute', left: part(x - w / 2, BAR_WIDTH), top: part(y - h / 2, BAR_HEIGHT), width: part(w, BAR_WIDTH), height: part(h, BAR_HEIGHT) }}
          />
        );
      }) : null}
      {taps ? <TableSpots bar={bar} whose={(guest) => inGlass(now, m, guest).whose} taps={taps} /> : null}
    </View>
  );
}

const part = (n: number, of: number) => `${(n / of) * 100}%` as const;

/** What a bubble is for, or the place in it, and the word on its tag. They stay in it at any text size. */
function Words({ id, place, empty, isNew, px }: { id: BubbleId; place?: { word: string; english?: string }; empty: boolean; isNew?: boolean; px: number }) {
  const { fontScale } = useWindowDimensions();
  const { bubbles, scale } = LAYOUT, [x, y] = bubbles[id];
  const tag = isNew ? <NewTag x={(x + NEW_TAG.x * scale) * px} y={(y + NEW_TAG.y * scale) * px} px={scale * px} /> : null;
  if (!place && !empty) return tag;
  const wanted = (empty ? type.subhead : type.callout).fontSize * fontScale, w = BUBBLE_BOX.width * scale * px, h = BUBBLE_BOX.height * scale * px;
  const lines = LABELS[id].split(' '), sizes = place && placeSizes(place, BUBBLE_ROOM, px * scale, wanted), size = sizes?.word ?? wordSize(lines, BUBBLE_ROOM, px * scale, wanted);
  return (
    <>
      <View style={{ position: 'absolute', left: x * px - w / 2, top: y * px - h / 2, width: w, height: h, alignItems: 'center', justifyContent: 'center' }}>
        {(place ? [place.word] : lines).map((line) => <Text key={line} allowFontScaling={false} numberOfLines={1} style={{ fontSize: size, lineHeight: size * 1.16, fontWeight: empty ? '600' : '700', color: empty ? WORDS.empty : WORDS.full }}>{line}</Text>)}
        {sizes?.english ? <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: sizes.english, lineHeight: sizes.english * 1.16, fontWeight: '600', color: WORDS.full }}>{place!.english}</Text> : null}
      </View>
      {tag}
    </>
  );
}

/** On a bubble whose answer isn't what it was last time. */
function NewTag({ x, y, px }: { x: number; y: number; px: number }) {
  const { fontScale } = useWindowDimensions();
  const size = Math.min(NEW_TAG.height * px * 0.62, type.footnote.fontSize * fontScale), w = size * 3.4, h = size * 1.6;
  return (
    <View style={{ position: 'absolute', left: x - w / 2, top: y - h / 2, width: w, height: h, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: PICKED_EDGE, borderWidth: 2, borderColor: WORDS.full }}>
      <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: size, lineHeight: size * 1.2, fontWeight: '700', color: WORDS.full }}>New</Text>
    </View>
  );
}

/** Their name, on the table. Dashed while it isn't known, when a tap asks for ways to ask for it. Once it's known, one that was `told` opens the line it was in. */
function Plate({ name, told, at: [x, y], px, picked, label, onPress }: { name?: string; told?: boolean; at: readonly [number, number]; px: number; picked?: boolean; label?: (open: boolean) => string; onPress?: () => void }) {
  const { fontScale } = useWindowDimensions();
  const open = !name, taps = (open || told) && onPress, { paper, edge, ink } = open ? PLATE.empty : PLATE.full;
  const said = name ?? LABELS.name, size = wordSize([said], PLATE_ROOM, px, type.footnote.fontSize * 1.1 * fontScale);
  // As wide as the name needs, so a short one leaves the glasses beside it clear.
  const w = (PLATE_ROOM.width + 14) * px, h = (PLATE_ROOM.height + 4) * px;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: x * px - w / 2, top: y * px - h / 2, width: w, height: h, alignItems: 'center' }}>
      <Pressable
        disabled={!taps}
        onPress={onPress}
        hitSlop={10}
        accessibilityRole={taps ? 'button' : undefined}
        accessibilityLabel={taps ? label?.(open) : undefined}
        accessibilityElementsHidden={!taps}
        accessibilityState={taps ? { expanded: picked } : undefined}
        style={{ height: h, minWidth: w * 0.62, maxWidth: w, paddingHorizontal: 7 * px, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, backgroundColor: paper, borderWidth: 2, borderStyle: open && !picked ? 'dashed' : 'solid', borderColor: picked ? PICKED_EDGE : edge }}
      >
        <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize: size, lineHeight: size * 1.2, fontWeight: '700', color: ink }}>{said}</Text>
      </Pressable>
    </View>
  );
}
