import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, ScrollView, useWindowDimensions, View, type ViewInstance } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { scrolledUnderPill } from '../../core/underPill';
import { hasThai, romanLanguage } from '../../core/script';
import { READABLE_WIDTH } from '../../core/wide';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import type { ContrastWord, ShownSentence } from '../../tools/contrasts';
import { pileOf, pilesPerRow, shownMeaning, sortedFirst, sortSet, type SortRun } from '../../tools/contrastSort';
import { shaken } from '../AnswerChoice';
import { haptic } from '../haptics';
import { Tappable, Text } from '../kit';
import { useCardScrolled } from '../LanguagePill';
import { Pop, Reveal, useReduceMotion } from '../motion';
import { RomanizationButton, RomanOnly, useRomanFace } from '../Romanization';
import { RoundProgress } from '../RoundProgress';
import { Backing, backed, ledge } from '../shapes';
import { TapSentence } from '../TapSentence';
import { LEDGE, radius, smooth, space, type, useTheme } from '../theme';
import { ContrastRules } from './ContrastParts';

/**
 * Sorting meanings (src/tools/contrastSort.ts), on a Which word fits card (SkillSort.tsx) and in Similar words on the Practice
 * tab (SortMode.tsx): the meaning to place, and a pile for each of the set's words. It's dragged onto a pile, or the pile is
 * tapped, which is also how VoiceOver does it. A right one lands with the phrase that says it; a wrong one gives way to both
 * words' rules, until the footer's Got it. The button under it all is the screen's own.
 *
 * The drag runs on the UI thread, the piles measured as the finger lands. The board doesn't scroll while there's a meaning to drag that
 * fits on it: the piles fill what's left of the card, and a full one shows its latest. Once done they're as tall as what's on them.
 */

/** The room the meaning has over the piles, so they stay where they are from one to the next. */
const DEAL = 132;
/** The least a pile gets where they are side by side, and where each is a row. */
const PILE_TALL = 112;
const PILE_ROW = 68;
/** How the meaning settles back when it's let go off the piles. */
const BACK = { damping: 18, stiffness: 240, mass: 1 } as const;

interface Rect { x: number; y: number; width: number; height: number }

export function SortBoard({ run, onPut, say, prepare, head }: {
  run: SortRun;
  onPut: (pile: number) => void;
  /** A sound nobody asked for: the phrase, as its meaning lands. */
  say: (text: string) => void;
  /** Readies what `say` will be asked for. */
  prepare: (text: string) => void;
  /** Over the board, scrolling with it: a card's chip. */
  head?: React.ReactNode;
}) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const cardScrolled = useCardScrolled();
  const [width, setWidth] = useState(0);
  const [room, setRoom] = useState({ view: 0, content: 0 });
  const piles = useRef<(ViewInstance | null)[]>([]);
  const rects = useSharedValue<Rect[]>([]);
  // The pile the meaning is over, -1 for none.
  const over = useSharedValue(-1);
  // Romanization opened on the last sort closes on this one.
  useRomanFace(`sort ${run.setId} ${run.deal.join(' ')}`);
  const found = sortSet(run.setId);
  const on = run.left[0];
  const meaning = on === undefined ? undefined : shownMeaning(run, on);
  const filled = meaning?.filled;
  useEffect(() => { if (filled) prepare(filled); }, [filled]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!found) return null;
  const { set, language } = found;
  const waiting = !!meaning && run.wrong === undefined;
  const perRow = width ? pilesPerRow(set.words.length, width, space.s, fontScale) : set.words.length;
  const rows = Array.from({ length: Math.ceil(set.words.length / perRow) }, (_, i) => set.words.slice(i * perRow, (i + 1) * perRow));

  const put = (pile: number) => {
    if (!waiting || on === undefined) return;
    const answer = pileOf(run, on)!;
    const right = pile === answer;
    if (right) haptic.right(); else haptic.wrong();
    AccessibilityInfo.announceForAccessibility(right ? 'Right.' : `Incorrect. It's ${set.words[answer].word}.`);
    onPut(pile);
    if (right) say(meaning.filled);
  };
  const measure = () => {
    const at: Rect[] = [];
    piles.current.slice(0, set.words.length).forEach((v, i) => v?.measureInWindow((x, y, w, h) => {
      at[i] = { x, y, width: w, height: h };
      rects.value = [...at];
    }));
  };

  return (
    <ScrollView
      scrollEnabled={!waiting || room.content > room.view + 1}
      onScroll={(e) => cardScrolled(scrolledUnderPill(e.nativeEvent.contentOffset.y))}
      scrollEventThrottle={16}
      onLayout={(e) => { const view = e.nativeEvent.layout.height; setRoom((r) => ({ ...r, view })); }}
      onContentSizeChange={(_w, content) => setRoom((r) => ({ ...r, content }))}
      contentContainerStyle={{ flexGrow: 1, padding: space.l, gap: space.m, width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}
    >
      {head}
      <RoundProgress results={run.first} total={run.deal.length} at={waiting ? run.deal.indexOf(on!) : undefined} />
      {/* Over the piles, which come after it, while it's dragged across them. */}
      <View style={{ minHeight: DEAL, alignItems: 'center', justifyContent: 'center', gap: space.s, zIndex: 1 }}>
        {!meaning ? (
          <Reveal rise={6} style={{ alignItems: 'center', gap: space.m }}>
            <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text, textAlign: 'center' }}>{`${sortedFirst(run)} of ${run.deal.length} right the first time`}</Text>
            {set.sentences.some((s) => s.roman) ? <RomanizationButton /> : null}
          </Reveal>
        ) : run.wrong !== undefined ? (
          <Reveal rise={6} style={{ alignSelf: 'stretch' }}>
            <ContrastRules answer={meaning.answer} missed={set.words[run.wrong]} language={language}>
              <Text style={{ ...type.headline, color: c.text }}>{meaning.english}</Text>
            </ContrastRules>
          </Reveal>
        ) : (
          <>
            {/* Over the line under it, too, which would otherwise be drawn across it. */}
            <Reveal key={`${on} ${run.left.length} ${run.placed.length}`} rise={6} duration={160} style={{ zIndex: 1 }}>
              <Tile text={meaning.english} rects={rects} over={over} onTouch={measure} onPut={put} />
            </Reveal>
            {run.placed.length ? null : <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center', marginTop: LEDGE }}>Drag it onto the word it goes with, or tap the word.</Text>}
          </>
        )}
      </View>
      <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexGrow: 1, gap: space.s }}>
        {rows.map((words, r) => (
          <View key={r} style={{ flexGrow: 1, flexDirection: 'row', gap: space.s }}>
            {words.map((word, w) => {
              const i = r * perRow + w;
              return (
                <Pile
                  key={word.word}
                  ref={(v) => { piles.current[i] = v; }}
                  index={i}
                  word={word}
                  language={language}
                  row={perRow === 1}
                  over={over}
                  state={run.wrong === undefined || !meaning ? undefined : run.wrong === i ? 'wrong' : pileOf(run, on) === i ? 'right' : undefined}
                  meaning={waiting ? meaning.english : undefined}
                  onPress={() => put(i)}
                  open={!meaning}
                  landed={run.placed.filter((p) => pileOf(run, p) === i).reverse().flatMap((p) => { const s = shownMeaning(run, p); return s ? [{ id: p, ...s }] : []; })}
                />
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/** The meaning to place. It follows the finger, and goes to the pile the finger is over when it's let go, or back. */
function Tile({ text, rects, over, onTouch, onPut }: { text: string; rects: SharedValue<Rect[]>; over: SharedValue<number>; /** A finger has landed on it: the piles are measured now, so they're known however quickly it's flicked. */ onTouch: () => void; onPut: (pile: number) => void }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const held = useSharedValue(0);
  // The gesture's callbacks reach JS through these, so they act on the board as it is now.
  const latest = useRef({ onTouch, onPut });
  latest.current = { onTouch, onPut };
  const touched = () => latest.current.onTouch();
  const lifted = () => haptic.lift();
  const drop = (pile: number) => latest.current.onPut(pile);
  const tick = () => haptic.select();
  const pan = usePanGesture({
    // From the first move, before the scroll view under it can take the touch.
    minDistance: 1,
    onBegin: () => { scheduleOnRN(touched); },
    onActivate: () => {
      held.value = withTiming(1, { duration: 120 });
      scheduleOnRN(lifted);
    },
    onUpdate: (e) => {
      x.value = e.translationX;
      y.value = e.translationY;
      // Half the gap between two piles counts as either, so there's nowhere among them that drops it.
      const at = rects.value.findIndex((r) => !!r && e.absoluteX >= r.x - 4 && e.absoluteX <= r.x + r.width + 4 && e.absoluteY >= r.y - 4 && e.absoluteY <= r.y + r.height + 4);
      if (at === over.value) return;
      over.value = at;
      if (at >= 0) scheduleOnRN(tick);
    },
    onFinalize: (e) => {
      const at = e.canceled ? -1 : over.value;
      over.value = -1;
      held.value = withTiming(0, { duration: 120 });
      if (at >= 0) { scheduleOnRN(drop, at); return; }
      x.value = withSpring(0, BACK);
      y.value = withSpring(0, BACK);
    },
  });
  const moving = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotate: `${reduce ? 0 : interpolate(x.value, [-160, 0, 160], [-4, 0, 4], Extrapolation.CLAMP)}deg` },
      { scale: reduce ? 1 : 1 + held.value * 0.03 },
    ],
  }));
  return (
    <GestureDetector gesture={pan}>
      <Reanimated.View accessible accessibilityRole="text" accessibilityHint="Pick the word it goes with" style={[{ maxWidth: 300, minWidth: 160, paddingHorizontal: space.xl, paddingVertical: space.l, ...backed(radius.l, 1) }, moving]}>
        <Backing round={radius.l} color={c.raised} border={1} borderColor={c.raisedEdge} edges={ledge(c.cards?.edge ?? c.raisedEdge)} />
        <Text maxFontSizeMultiplier={1.8} style={{ ...type.sheetTitle, fontWeight: '600', color: c.text, textAlign: 'center' }}>{text}</Text>
      </Reanimated.View>
    </GestureDetector>
  );
}

/** One word, and the meanings that have landed on it, the latest at the top. `open` once the sort is done: it's no longer a button, and shows all of them with their words to tap. */
function Pile({ ref, index, word, language, row, over, state, meaning, onPress, open, landed }: {
  ref: React.Ref<ViewInstance>;
  index: number;
  word: ContrastWord;
  language: Language;
  /** The width of the card, its meanings beside the word rather than under it. */
  row: boolean;
  over: SharedValue<number>;
  /** After a miss: the word it was put on, and the one it goes with. */
  state?: 'right' | 'wrong';
  /** The meaning a tap would put here. */
  meaning?: string;
  onPress: () => void;
  open: boolean;
  landed: (ShownSentence & { id: number })[];
}) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const { speech } = LANGUAGES[language];
  const shift = useSharedValue(0);
  useEffect(() => { if (state === 'wrong' && !reduce) shift.value = shaken(); }, [state, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const [mark, ink] = [state === 'right' ? c.countDue : state === 'wrong' ? c.danger : 'transparent', c.accent];
  const moving = useAnimatedStyle(() => ({ borderColor: over.value === index ? ink : mark, transform: [{ translateX: shift.value }] }));
  const thai = hasThai(word.word);
  const name = (
    <Text accessibilityLanguage={word.label ? 'en-US' : speech} maxFontSizeMultiplier={1.5} style={{ ...(thai ? { fontSize: 22, lineHeight: 34 } : type.sheetTitle), fontWeight: '700', color: state === 'wrong' ? c.danger : state === 'right' ? c.goodInk : c.text, textAlign: row ? 'left' : 'center', ...(row ? { width: '34%' } : null) }}>{word.word}</Text>
  );
  // Out of the pile's own height until it's `open`, so what lands never pushes the piles about.
  const list = (
    <View style={{ flex: open ? undefined : 1, flexGrow: 1, flexShrink: 1, overflow: 'hidden' }}>
      <View style={{ gap: space.s, ...(open ? null : { position: 'absolute', top: 0, left: 0, right: 0 }) }}>
        {landed.map((s) => <Landed key={s.id} said={s} language={language} open={open} />)}
      </View>
    </View>
  );
  return (
    <Reanimated.View ref={ref} collapsable={false} style={[{ flex: 1, borderWidth: 2, borderRadius: radius.l, ...smooth, backgroundColor: c.fill }, moving]}>
      <Tappable
        accessible={!open}
        disabled={!meaning}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={word.word}
        accessibilityLanguage={word.label ? 'en-US' : speech}
        accessibilityState={{ disabled: !meaning }}
        scaleTo={0.98}
        style={{ flexGrow: 1, minHeight: row ? PILE_ROW : PILE_TALL, padding: space.s, gap: space.s, ...(row ? { flexDirection: 'row', alignItems: 'stretch' } : null) }}
      >
        {name}
        {list}
      </Tappable>
    </Reanimated.View>
  );
}

/** A meaning on its pile: the English, and the phrase that says it. */
function Landed({ said, language, open }: { said: ShownSentence; language: Language; open: boolean }) {
  const c = useTheme();
  const { speech } = LANGUAGES[language];
  const style = { ...(hasThai(said.filled) ? { fontSize: 17, lineHeight: 28 } : type.callout), fontWeight: '500' as const, color: c.text };
  const markStyle = { fontWeight: '700' as const, color: c.goodInk };
  const phrase = (
    <Text accessibilityLanguage={speech} maxFontSizeMultiplier={1.6} style={style}>
      {said.before}<Text style={markStyle}>{said.fill}</Text>{said.after}
    </Text>
  );
  return (
    <Pop from={0.9}>
      <View style={{ backgroundColor: c.goodFill, borderRadius: radius.s, ...smooth, paddingHorizontal: space.s, paddingVertical: space.xs + 2, gap: 2 }}>
        <Text maxFontSizeMultiplier={1.6} style={{ ...type.caption, color: c.textBody }}>{said.english}</Text>
        {open ? <TapSentence language={language} english={said.english} style={style} markStyle={markStyle} segments={[{ text: said.before, marked: false }, { text: said.fill, marked: true }, { text: said.after, marked: false }]}>{phrase}</TapSentence> : phrase}
        {said.roman ? <RomanOnly><Text accessibilityLanguage={romanLanguage(said.roman, speech)} maxFontSizeMultiplier={1.6} style={{ ...type.footnote, color: c.textBody }}>{said.roman}</Text></RomanOnly> : null}
      </View>
    </Pop>
  );
}
