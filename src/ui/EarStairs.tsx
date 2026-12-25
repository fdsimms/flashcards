import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { Pressable, View } from 'react-native';
import { sounding } from '../core/sounding';
import type { EarMode, EarStep } from '../tools/earTraining/questions';
import { bassOf, isFlat, numberOf, stairAt, stairName, stairsFor, tileLines, type Stair } from '../tools/earTraining/stairs';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { radius, smooth, space, useTheme, type Colors } from './theme';

/** How much of a number's color is left in a pale step (answered, and it wasn't this one), and in a faint one (never an answer on this card). */
const PALE = 0.35;
const FAINT = 0.2;
const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;
/** The outline round a flat step, a wrong answer and the next place to fill, drawn over the box so it takes no room. */
const OUTLINE = 3;

/** The strip along the bottom of an inversion, in the color of the note that's at the bottom of the chord. */
const FOOT = 8;
/** The check mark beside the number on a tile too low for it to go under, and how low that is. */
const BESIDE = 10;
const LOW = 40;

/** The number's color, for a label like "6m" or "b3". */
const colorOf = (shades: Colors['numberBlock'], label: string): string => shades[numberOf(label) as keyof Colors['numberBlock']];

/** How a step or a place stands once the question is answered. */
export type EarMark = 'right' | 'wrong';

/**
 * A number in its color: bright, or `pale` with the label in the card's ink. A flat one is an outline, so it's never taken for the plain number. `wrong` is
 * outlined in ink and struck out. An inversion has a strip in its bass note's color, and a 7th or a sus chord its kind under its number.
 * Its box is laid out round its label, so the text size setting leaves both alone.
 */
export function NumberBox({ label, width, bright, faint, wrong, check, top, low, corner = radius.s + 2 }: {
  label: string;
  /** How wide the box is, to pick a size of text that fits; none for one with room to spare. */
  width?: number;
  bright: boolean;
  faint?: boolean;
  wrong?: boolean;
  /** The right answer: a check mark under the label, and filled even when it's flat. */
  check?: boolean;
  /** The label at the top, as on a bar, rather than in the middle. */
  top?: boolean;
  /** Too low for the check mark to go under the label: it's beside the number. */
  low?: boolean;
  corner?: number;
}) {
  const c = useTheme();
  const flat = isFlat(label);
  const filled = bright && (!flat || !!check);
  const ink = filled ? c.onNumber : faint ? c.textSecondary : c.text;
  const line = wrong ? c.text : flat && bright ? colorOf(c.numberLine, label) : undefined;
  const bass = bassOf(label);
  const { number, kind } = tileLines(label);
  const beside = check && low;
  const mark = check ? <Icon name="checkmark" size={top ? 18 : beside ? BESIDE : 12} color={ink} weight="bold" /> : null;
  const words = (text: string, fontSize: number, lineHeight: number) => (
    <Text allowFontScaling={false} numberOfLines={1} style={{ fontSize, lineHeight, fontWeight: faint ? '400' : '700', color: ink, textDecorationLine: wrong ? 'line-through' : 'none' }}>{text}</Text>
  );
  return (
    <View pointerEvents="none" style={{ ...FILL, alignItems: 'center', justifyContent: top ? 'flex-start' : 'center', paddingTop: top ? space.s : 0, paddingBottom: bass ? FOOT : 0, gap: top ? space.xs : 0 }}>
      <View style={{ ...FILL, borderRadius: corner, ...smooth, overflow: 'hidden', backgroundColor: colorOf(c.numberBlock, label), opacity: filled ? 1 : faint ? FAINT : PALE }}>
        {bass ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: FOOT, backgroundColor: colorOf(c.numberBlock, bass) }} /> : null}
      </View>
      {line ? <View style={{ ...FILL, borderRadius: corner, ...smooth, borderWidth: OUTLINE, borderColor: line }} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {kind ? words(number, 16, 17) : words(number, fitted(number, width === undefined || !beside ? width : width - BESIDE), bass ? 22 : 26)}
        {beside ? mark : null}
      </View>
      {kind ? words(kind, 11, 13) : null}
      {beside ? null : mark}
    </View>
  );
}

/** About how wide each character is, in ems, and the sizes a label may take: the largest that fits across its box. */
const EMS: Record<string, number> = { m: 0.92, i: 0.3, '/': 0.4 };
const SIZES = [22, 19, 16, 13, 11];
function fitted(label: string, width?: number): number {
  const ems = [...label].reduce((sum, ch) => sum + (EMS[ch] ?? 0.62), 0);
  return width === undefined ? SIZES[1] : SIZES.find((s) => s * ems <= width - space.xs - 2) ?? SIZES[SIZES.length - 1];
}

/**
 * The answers as Tinpan's staircase (src/tools/earTraining/stairs.ts), each step in its number's color. While the question is open a tap
 * is the answer; after it, `marks` says how each step stands and a tap plays that step, which is bright while it sounds. The steps
 * are narrow, so a tap in a gap goes to the nearest one.
 */
export function EarStairs({ mode, step, short, answered, marks, onPick, onHear }: {
  mode: EarMode;
  step: EarStep;
  /** Lower steps, for a screen with little room (`stairsFor`). */
  short: boolean;
  answered: boolean;
  /** The right answer and one picked wrong, by label. None after a run of several, which its places above the stairs show. */
  marks?: Readonly<Record<string, EarMark>>;
  onPick: (label: string) => void;
  onHear: (stair: Stair) => void;
}) {
  const [width, setWidth] = useState(0);
  const stairs = useMemo(() => stairsFor(mode, step, width, short), [mode, step, width, short]);
  const press = (s: Stair) => {
    if (!answered) return onPick(s.label);
    haptic.tap();
    // Named as the button pressed, so this step lights while it sounds and the play button doesn't turn into Pause.
    sounding.press(soundOf(s));
    onHear(s);
  };
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: stairs.height, alignSelf: 'stretch' }}>
      {width > 0 ? (
        <>
          <Pressable
            accessible={false}
            onPress={(e) => { const s = stairAt(stairs, e.nativeEvent.locationX, e.nativeEvent.locationY); if (s) press(s); }}
            style={FILL}
          />
          {stairs.steps.map((s) => <Step key={soundOf(s)} stair={s} answered={answered} mark={marks?.[s.label]} plain={!marks} onPress={() => press(s)} />)}
        </>
      ) : null}
    </View>
  );
}

const soundOf = (s: Stair): string => `stair ${s.label} ${s.semitones}`;

function Step({ stair: s, answered, mark, plain, onPress }: { stair: Stair; answered: boolean; mark?: EarMark; /** Nothing is marked, so every step stays bright. */ plain: boolean; onPress: () => void }) {
  const lit = useSyncExternalStore(sounding.subscribe, () => sounding.playing(soundOf(s)));
  const box = { position: 'absolute', left: s.x, top: s.y, width: s.width, height: s.height } as const;
  const shape = { label: s.label, width: s.width, top: !s.floating, low: s.height < LOW };
  if (!s.asked) {
    return <View accessible={false} importantForAccessibility="no-hide-descendants" pointerEvents="none" style={box}><NumberBox {...shape} bright={false} faint /></View>;
  }
  const name = stairName(s);
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={mark === 'right' ? `${name}, the right answer` : mark === 'wrong' ? `${name}, your answer` : name}
      accessibilityHint={answered ? 'Plays it' : undefined}
      scaleTo={0.96}
      style={box}
    >
      <NumberBox {...shape} bright={!answered || plain || mark === 'right' || lit} wrong={mark === 'wrong'} check={mark === 'right'} />
    </Tappable>
  );
}
