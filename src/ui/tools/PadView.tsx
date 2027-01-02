import React, { useMemo, useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { hasThai } from '../../core/script';
import { COUNTED, countedBy, COUNTS, drawingFor, romanOf, thaiNumber, type CountedId, type CountWord } from '../../reader/picture/counted';
import { PAD_TITLE, pageSaid, standsFor, type Draw, type Page } from '../../reader/picture/lesson';
import { HEADING, PAD_HEIGHT, PAD_TOP, PAD_WIDTH, padSvg, PAGE, PAPER } from '../../reader/picture/pad';
import { SLIP } from '../../reader/picture/padLine';
import type { Mood } from '../../reader/picture/people';
import { Icon, Tappable, Text } from '../kit';
import { MIN_TAP, type } from '../theme';
import { useSoundingButton, type PlaySound } from '../useSoundingButton';
import { Layer } from './PictureView';

/** The smallest the English on the pad gets: a caption's size. Narrower than this, on a row of the list, only drawings are on it. */
const LEAST = type.caption.fontSize, READABLE = 220;

/** What a page is drawn by: a hundredth of the pad's width, the smallest English on it, and whether there's room to read any. */
export interface PadRoom { u: number; small: number; readable: boolean }

/**
 * The tutor, and the notepad between you (src/reader/picture/pad.ts) with `children` written on it under its `title`. `only`: the pad alone,
 * where there's little height. What's on it is as big as the pad leaves room for, whatever the text size. `label` is what VoiceOver says;
 * without it, it's only an example and is passed over. `corner`: a button beside the title.
 */
export function PadFrame({ title, mood, only = false, label, corner, children, style }: { title: string; mood: Mood; only?: boolean; label?: string; corner?: (room: PadRoom) => React.ReactNode; children: (room: PadRoom) => React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const [width, setWidth] = useState(0);
  const height = PAD_HEIGHT - (only ? PAD_TOP : 0);
  const scene = useMemo(() => padSvg(mood, only), [mood, only]);
  // Thai's taller line would put the title down on the rule under it.
  /** From a part of the whole picture to a part of what's shown of it. */
  const down = (part: number): `${number}%` => `${((part * PAD_HEIGHT - (only ? PAD_TOP : 0)) / height) * 100}%`;
  const u = width / 100, small = Math.max(LEAST, 3.5 * u), readable = width >= READABLE, room = { u, small, readable }, beside = corner?.(room);
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} accessibilityElementsHidden={!label} style={[{ width: '100%', aspectRatio: PAD_WIDTH / height, overflow: 'hidden' }, style]}>
      <View accessible={!!label} accessibilityRole="image" accessibilityLabel={label} style={StyleSheet.absoluteFill}><Layer xml={scene} /></View>
      {readable ? <Ink size={small} bold quiet style={{ position: 'absolute', left: `${HEADING.left * 100}%`, top: down(HEADING.top), ...(hasThai(title) ? { marginTop: -0.55 * small } : {}) }}>{title}</Ink> : null}
      <View
        pointerEvents="box-none"
        style={{ position: 'absolute', left: `${PAGE.left * 100}%`, right: `${PAGE.right * 100}%`, top: down(PAGE.top), bottom: `${((PAGE.bottom * PAD_HEIGHT) / height) * 100}%`, alignItems: 'center', justifyContent: 'center', gap: 2 * u }}
      >
        {width ? children(room) : null}
      </View>
      {beside ? <View style={{ position: 'absolute', right: '5.5%', top: down(0.452) }}>{beside}</View> : null}
    </View>
  );
}

/** A lesson's pad, with what `page` says on it. `onWord` says one of two words to pick from, and `onWhy` opens the explanation of the one just told. */
export function PadView({ page, label, onWord, onWhy, ...rest }: { page: Page; mood: Mood; only?: boolean; /** VoiceOver says what's on it. */ label?: boolean; onWord?: (word: CountWord) => ReturnType<PlaySound>; onWhy?: (word: CountWord) => void; style?: StyleProp<ViewStyle> }) {
  return (
    <PadFrame
      title={PAD_TITLE}
      label={label ? pageSaid(page) : undefined}
      corner={({ u, small }) => (page.page === 'told' && onWhy ? (
        <Tappable
          onPress={() => onWhy(COUNTED[page.thing.id].word)}
          accessibilityRole="button"
          accessibilityLabel={`Why ${COUNTED[page.thing.id].word}?`}
          hitSlop={{ top: 10, bottom: 12 }}
          style={{ paddingHorizontal: 3 * u, minWidth: MIN_TAP, height: small * 1.7, alignItems: 'center', justifyContent: 'center', borderRadius: small, backgroundColor: PAPER.gold }}
        >
          <Ink size={small} bold color={PAPER.onGold}>Why?</Ink>
        </Tappable>
      ) : null)}
      {...rest}
    >
      {(room) => <Written page={page} {...room} onWord={onWord} />}
    </PadFrame>
  );
}

export function Ink({ size, bold, quiet, color, thai, style, children }: { size: number; bold?: boolean; quiet?: boolean; color?: string; thai?: boolean; style?: React.ComponentProps<typeof Text>['style']; children: React.ReactNode }) {
  return (
    <Text allowFontScaling={false} accessibilityLanguage={thai ? 'th-TH' : undefined} style={[{ fontSize: size, lineHeight: size * (thai ? 1.45 : 1.25), fontWeight: bold ? '700' : thai ? '600' : '400', color: color ?? (quiet ? PAPER.quiet : PAPER.ink), textAlign: 'center' }, style]}>{children}</Text>
  );
}

function Drawing({ id, size }: { id: CountedId; size: number }) {
  return <SvgXml xml={drawingFor(id)} width={size} height={size} />;
}

/** A word on a slip of paper. `gold`: the one being learned. `unsure`: it may have been misheard. */
export function Slip({ word, under, size, small, gold, unsure, tight }: { word: string; under?: string; size: number; small: number; gold?: boolean; unsure?: boolean; tight?: boolean }) {
  return (
    <View style={{ alignItems: 'center', minWidth: size * (tight ? SLIP.least : 2.6), paddingHorizontal: size * SLIP.sides, paddingVertical: tight ? 0 : size * 0.16, borderRadius: 10, backgroundColor: unsure ? 'transparent' : gold ? PAPER.gold : PAPER.tile, borderWidth: SLIP.edge, borderColor: unsure ? PAPER.unsure : 'transparent' }}>
      <Ink thai size={size}>{word}</Ink>
      {under ? <Ink size={small} color={gold ? PAPER.onGold : PAPER.quiet}>{under}</Ink> : null}
    </View>
  );
}

export function Gap({ size }: { size: number }) {
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', minWidth: size * 2.6, borderRadius: 10, borderWidth: 2, borderStyle: 'dashed', borderColor: PAPER.gap }}>
      <Ink size={size} bold quiet>?</Ink>
    </View>
  );
}

export const Across = ({ gap, children }: { gap: number; children: React.ReactNode }) => <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap }}>{children}</View>;

/** Said by somebody else in a tint of its own, so it isn't taken for a word on the page. */
export function Note({ size, children }: { size: number; children: string }) {
  return <View style={{ borderRadius: size * 2, backgroundColor: PAPER.fixFill, paddingHorizontal: size, paddingVertical: size * 0.25 }}><Ink size={size} bold color={PAPER.fix}>{children}</Ink></View>;
}

/** What the learner said, a slip for each word, as big as fits on one line. */
function SaidWords({ said, at, u, small }: { said: readonly string[]; at?: number; u: number; small: number }) {
  const letters = said.reduce((n, w) => n + Math.max(4, [...w].length), 0), size = Math.min(7 * u, (78 * u) / (letters * 0.62 + said.length * 0.4));
  return <Across gap={2 * u}>{said.map((w, i) => <Slip key={i} word={w} size={size} small={small} unsure={i === at} />)}</Across>;
}

function Written({ page: p, u, small, readable, onWord }: { page: Page; u: number; small: number; readable: boolean; onWord?: (word: CountWord) => ReturnType<PlaySound> }) {
  const noun = (d: Draw) => <Slip word={COUNTED[d.id].thing} under={COUNTED[d.id].name} size={longNoun(d.id) ? 5.2 * u : 7 * u} small={small} />;
  const number = (d: Draw) => <Slip word={thaiNumber(d.count)} under={String(d.count)} size={7 * u} small={small} />;
  switch (p.page) {
    case 'title': return <Across gap={4 * u}>{(['mango', 'handbag', 'coffee'] as const).map((id) => <Drawing key={id} id={id} size={19 * u} />)}</Across>;
    case 'yours': return (
      <>
        <Note size={Math.max(13, 3.9 * u)}>Your turn</Note>
        <Ink size={Math.max(15, 4.8 * u)} style={{ maxWidth: 74 * u }}>Count something of yours.</Ink>
      </>
    );
    case 'notes': return <Across gap={2 * u}>{p.words.map((w) => <Slip key={w} word={w} under={COUNTS[w].short} size={7 * u} small={small} />)}</Across>;
    case 'draw': {
      const many = p.things.reduce((n, d) => n + d.count, 0), two = p.things.length > 1, size = Math.min(two ? 18 * u : 21 * u, (82 * u) / (many + (two ? 0.6 : 0) + 0.15 * many), p.words.length ? 15 * u : Infinity);
      return (
        <>
          {p.words.length && readable ? <Across gap={2 * u}>{p.words.map((w) => <Slip key={w} word={w} size={5.6 * u} small={small} tight />)}</Across> : null}
          <Across gap={size * 0.6}>
            {p.things.map((d, i) => (
              // One that's been counted already goes quiet, so what's left is plain.
              <View key={i} style={{ flexDirection: 'row', gap: size * 0.12, opacity: p.done.includes(i) ? 0.35 : 1 }}>
                {Array.from({ length: d.count }, (_, n) => <Drawing key={n} id={d.id} size={size} />)}
              </View>
            ))}
          </Across>
        </>
      );
    }
    case 'meet': return (
      <Across gap={4 * u}>
        <Slip word={p.word} under={romanOf(p.word)} size={9 * u} small={small} gold />
        <View style={{ alignItems: 'center', gap: u }}>
          <Across gap={2 * u}>{countedBy(p.word).slice(0, 3).map((id) => <Drawing key={id} id={id} size={15 * u} />)}</Across>
          <Ink size={small} quiet>{COUNTS[p.word].on}</Ink>
        </View>
      </Across>
    );
    case 'said': return <><Note size={Math.max(13, 3.9 * u)}>Almost. What would you change?</Note><SaidWords said={p.said} u={u} small={small} /></>;
    case 'heard': return <><Ink size={small} quiet>Did you say this?</Ink><SaidWords said={p.said} at={p.at} u={u} small={small} /></>;
    case 'gap': return <Across gap={2 * u}>{noun(p.thing)}{number(p.thing)}<Gap size={7 * u} /></Across>;
    case 'told': return <Across gap={2 * u}>{noun(p.thing)}{number(p.thing)}<Slip word={COUNTED[p.thing.id].word} under={romanOf(COUNTED[p.thing.id].word)} size={7 * u} small={small} gold /></Across>;
    case 'choice': return (
      <>
        <Across gap={2 * u}><Slip word={COUNTED[p.thing.id].thing} size={5.2 * u} small={small} tight /><Slip word={thaiNumber(p.thing.count)} size={5.2 * u} small={small} tight /><Gap size={5.2 * u} /></Across>
        <Across gap={3 * u}>{p.words.map((w) => <Either key={w} word={w} id={standsFor(w, p.thing.id)} u={u} onPress={onWord} />)}</Across>
      </>
    );
  }
}
/** แอปเปิ้ล and กระเป๋า are wide at the size the others are written. */
const longNoun = (id: CountedId): boolean => COUNTED[id].thing.length > 6;

/** One of two to pick from: a tap says it, and the learner answers by saying the whole line. */
function Either({ word, id, u, onPress }: { word: CountWord; id: CountedId; u: number; onPress?: (word: CountWord) => ReturnType<PlaySound> }) {
  const { playing, loading, tap } = useSoundingButton();
  return (
    <Tappable
      disabled={!onPress}
      onPress={() => { if (onPress) tap(() => onPress(word)); }}
      accessibilityRole="button"
      accessibilityLabel={`Play ${word}`}
      accessibilityState={{ busy: loading }}
      hitSlop={6}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 1.5 * u, minHeight: Math.min(MIN_TAP, 13 * u), paddingLeft: 1.5 * u, paddingRight: 3 * u, borderWidth: 1.5, borderColor: PAPER.gap, borderRadius: 12, backgroundColor: PAPER.option }}
    >
      <Drawing id={id} size={10 * u} />
      <Ink thai size={6 * u}>{word}</Ink>
      <Icon name={playing ? 'pause.fill' : 'play.fill'} size={Math.max(13, 4 * u)} color={PAPER.link} />
    </Tappable>
  );
}
