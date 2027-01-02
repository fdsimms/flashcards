import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { cardScrolls, clampScroll, heldAfter, litPart, WORD_PART, type CardPart, type HeldPart } from '../core/cardParts';
import { Chip } from './kit';
import { useTableColor } from './ReviewTable';
import { PINNED_HEIGHT, answerTop, belowPinned, wordGone } from '../core/pinnedWord';
import { scrolledUnderPill } from '../core/underPill';
import { Reveal, useReduceMotion } from './motion';
import { MIN_TAP, radius, space } from './theme';
import { useAnswerScroll } from './useAnswerScroll';
import { useFlash } from './useFlash';
import type { useKeyboardScroll } from './useKeyboardScroll';

/** Above a part that's been scrolled to, so its heading isn't against the card's edge. */
const ABOVE = space.l;
/** How long a part stays tinted once it's scrolled to (ms). */
const HOLD = 350;
/** How wide the fade at the end of the pills is. */
const FADE = space.l;

type Shown = { lit: string | undefined; scrolls: boolean; /** The card's word is out of view (PinnedWord.tsx). */ gone: boolean; /** The card has left its top (the language pill hides). */ scrolled: boolean };

/**
 * Where a card's parts are and which one is on screen. It's kept out of React state on purpose: the lit pill follows the
 * scroll, and only the pills (`JumpPills`) should draw again for it, never the whole review screen.
 */
export class CardJump {
  private views = new Map<string, { view: ViewInstance; flash: () => void }>();
  private tops = new Map<string, number>();
  private place = { y: 0, view: 0, content: 0 };
  private held: HeldPart | undefined;
  private shown: Shown = { lit: undefined, scrolls: false, gone: false, scrolled: false };
  /** A native card's word and how far down the card's content it ends. */
  private word: { view: ViewInstance; bottom?: number } | undefined;
  /** What a template card's page says of its own word. */
  private pageGone = false;
  private pageAway = false;
  /** How tall the pinned bar was last drawn. */
  barHeight = PINNED_HEIGHT;
  /** Run when the bar turns out another height, which the scroll to the answer made room by. */
  onBar: () => void = () => {};
  private listeners = new Set<() => void>();

  constructor(private scroll: RefObject<ScrollViewInstance | null>) {}

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  current = () => this.shown;

  private show(next: Shown) {
    if (next.lit === this.shown.lit && next.scrolls === this.shown.scrolls && next.gone === this.shown.gone && next.scrolled === this.shown.scrolled) return;
    this.shown = next;
    this.listeners.forEach((l) => l());
  }

  private update() {
    this.show({ lit: this.held?.key ?? litPart([...this.tops].map(([key, top]) => ({ key, top })), this.place), scrolls: cardScrolls(this.place), gone: this.pageGone || wordGone(this.word?.bottom, this.place.y), scrolled: this.pageAway || scrolledUnderPill(this.place.y) });
  }

  /**
   * Measured against what the card scrolls, since a part's own layout only says where it is in the box around it. Run whenever a
   * part or the card's content changes size, and what's found is kept: an answer needn't come back at once, so a tap uses the last one.
   */
  measure = () => {
    const content = this.scroll.current?.getInnerViewRef();
    if (!content) return;
    const word = this.word;
    word?.view.measureLayout(content, (_x, y, _w, height) => {
      if (this.word !== word) return;
      word.bottom = y + height;
      this.update();
    });
    this.views.forEach(({ view }, key) => view.measureLayout(content, (_x, y) => {
      if (this.views.get(key)?.view !== view) return;
      this.tops.set(key, y);
      this.update();
    }));
  };

  add(key: string, view: ViewInstance, flash: () => void) {
    this.views.set(key, { view, flash });
    return () => { this.views.delete(key); this.tops.delete(key); };
  }

  /** The card's word, until the returned function takes it away. */
  markWord(view: ViewInstance) {
    const word = { view };
    this.word = word;
    return () => { if (this.word === word) { this.word = undefined; this.update(); } };
  }

  barSized = (height: number) => {
    if (height === this.barHeight) return;
    this.barHeight = height;
    this.onBar();
  };

  /** Where Show answer scrolls for a divider at `y`. The word is measured afresh: it moves as the answer comes in under it. */
  answerTop = (y: number, clearance: number, to: (top: number) => void) => {
    const content = this.scroll.current?.getInnerViewRef();
    const word = this.word;
    if (!content || !word) { to(y - clearance); return; }
    word.view.measureLayout(content, (_x, wordY, _w, height) => to(answerTop(y, clearance, wordY + height, this.barHeight, space.s)));
  };

  paged = (gone: boolean) => { this.pageGone = gone; this.update(); };
  pageScrolled = (scrolled: boolean) => { this.pageAway = scrolled; this.update(); };

  /** A new card, or the question again: at the top, with nothing chosen. */
  reset() { this.held = undefined; this.place.y = 0; this.pageGone = false; this.pageAway = false; this.update(); }
  /** A drag takes over from a scroll still on its way. */
  dragged = () => { this.held = undefined; };
  scrolled = (y: number) => { this.place.y = y; this.held = heldAfter(this.held, y); this.update(); };
  sized = (view: number) => { this.place.view = view; this.update(); };
  filled = (content: number) => { this.place.content = content; this.measure(); };

  go(key: string, animated: boolean) {
    const top = this.tops.get(key);
    if (top === undefined) return;
    // The word goes to the very top, with the question over it.
    const target = key === WORD_PART ? 0 : clampScroll(belowPinned(top - ABOVE, this.word?.bottom, this.barHeight), this.place.view, this.place.content);
    this.held = heldAfter({ key, target, arrived: false }, this.place.y);
    this.update();
    this.scroll.current?.scrollTo({ y: target, animated });
    if (key !== WORD_PART) this.views.get(key)?.flash();
  }
}

/**
 * Review's pills that scroll the card to a part of its answer (`cardParts`). `scrollProps` go on the card's ScrollView in place of
 * `useKeyboardScroll`'s, which it runs too, with `useAnswerScroll`'s (`mark` goes on the divider above the answer); `jump` goes to
 * `CardBack` and `JumpPills`. `showing` is the card on screen, so another starts at its top. `clearance` clears the language pill.
 */
export function useCardJump(showing: string | undefined, revealed: boolean, keyboard: ReturnType<typeof useKeyboardScroll>, clearance: number) {
  const ref = keyboard.scrollProps.ref;
  const jump = useMemo(() => new CardJump(ref), [ref]);
  const place = useCallback((y: number, to: (top: number) => void) => jump.answerTop(y, clearance, to), [jump, clearance]);
  const answer = useAnswerScroll(ref, showing, revealed, clearance, place);
  useLayoutEffect(() => { jump.onBar = answer.again; }, [jump, answer.again]);
  useLayoutEffect(() => { jump.reset(); }, [jump, showing, revealed]);
  return {
    jump,
    mark: answer.mark,
    /** Ends the scroll to the answer, which would otherwise pull the card back there when its layout next changes. */
    go: (key: string, animated: boolean) => { answer.stop(); jump.go(key, animated); },
    scrollProps: {
      ...keyboard.scrollProps,
      ...answer.scrollProps,
      onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { keyboard.scrollProps.onScroll(e); jump.scrolled(e.nativeEvent.contentOffset.y); },
      onScrollBeginDrag: jump.dragged,
      onLayout: (e: LayoutChangeEvent) => { answer.scrollProps.onLayout(); jump.sized(e.nativeEvent.layout.height); },
      onContentSizeChange: (_width: number, height: number) => jump.filled(height),
    },
  };
}

/** Around one part of a card's answer, so a pill can scroll to it and tint it. A plain view without `jump`. */
export function JumpTarget({ jump, part, children }: { jump?: CardJump; part: string; children: React.ReactNode }) {
  const ref = useRef<ViewInstance>(null);
  const { flash, tint } = useFlash(HOLD, { top: -space.s, bottom: -space.s, left: -space.s, right: -space.s, borderRadius: radius.l });
  const start = useRef(flash);
  start.current = flash;
  // Before its first onLayout, which measures every part.
  useLayoutEffect(() => (jump && ref.current ? jump.add(part, ref.current, () => start.current()) : undefined), [jump, part]);
  return (
    <View ref={ref} onLayout={jump?.measure}>
      {children}
      {jump ? tint : null}
    </View>
  );
}

/** Around the card's word, so the pinned bar knows when it has gone. A plain view without `jump`. */
export function WordTarget({ jump, children }: { jump?: CardJump; children: React.ReactNode }) {
  const ref = useRef<ViewInstance>(null);
  useLayoutEffect(() => (jump && ref.current ? jump.markWord(ref.current) : undefined), [jump]);
  return <View ref={ref} onLayout={jump?.measure}>{children}</View>;
}

type PillsProps = {
  jump: CardJump;
  parts: readonly CardPart[];
  onGo: (key: string, animated: boolean) => void;
  /** At the row's end, past the pills: the button that turns the card back. */
  end: React.ReactNode;
};

/**
 * The pills in Review's footer: one for each part of the answer, the one on screen lit. They take the place of the Last answer line
 * (`children`), at its height, so the footer has one row there and nothing moves the card. The line stays while `on` is false (the
 * question, a field being edited) and on a card that fits without scrolling. `card` names the card, so another starts its own row.
 */
export function JumpPills({ on, card, children, ...props }: PillsProps & { on: boolean; card: string | undefined; children: React.ReactNode }) {
  const { scrolls } = useSyncExternalStore(props.jump.subscribe, props.jump.current);
  return on && scrolls && props.parts.length > 1 ? <PillRow key={card} {...props} /> : <>{children}</>;
}

function PillRow({ jump, parts, onGo, end }: PillsProps) {
  const { lit } = useSyncExternalStore(jump.subscribe, jump.current);
  const reduce = useReduceMotion();
  const ground = useTableColor();
  const row = useRef<ScrollViewInstance>(null);
  const room = useRef({ view: 0, content: 0 });
  const pills = useRef(new Map<string, { x: number; width: number }>());
  // The lit pill stays in view when there are more than fit across the phone.
  useEffect(() => {
    const pill = lit === undefined ? undefined : pills.current.get(lit);
    if (pill) row.current?.scrollTo({ x: clampScroll(pill.x - (room.current.view - pill.width) / 2, room.current.view, room.current.content), animated: !reduce });
  }, [lit, reduce]);
  return (
    <Reveal rise={0} style={{ flexDirection: 'row', alignItems: 'center', marginLeft: -space.l }}>
      <View style={{ flex: 1 }}>
        <ScrollView
          ref={row}
          horizontal
          showsHorizontalScrollIndicator={false}
          accessibilityLabel="Parts of this card"
          onLayout={(e) => { room.current.view = e.nativeEvent.layout.width; }}
          onContentSizeChange={(width) => { room.current.content = width; }}
          contentContainerStyle={{ gap: space.s, paddingLeft: space.l, paddingRight: FADE, minHeight: MIN_TAP, alignItems: 'center' }}
        >
          {parts.map((p) => (
            <View key={p.key} onLayout={(e) => { pills.current.set(p.key, { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width }); }}>
              <Chip label={p.label} selected={p.key === (lit ?? WORD_PART)} accessibilityLabel={`Go to ${p.label}`} onPress={() => onGo(p.key, !reduce)} />
            </View>
          ))}
        </ScrollView>
        {/* A pill that runs on under the button at the end fades out, so the row reads as one that scrolls. */}
        <Svg pointerEvents="none" width={FADE} height="100%" style={{ position: 'absolute', top: 0, bottom: 0, right: 0 }}>
          <Defs>
            <LinearGradient id="pillFade" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor={ground} stopOpacity={0} />
              <Stop offset="1" stopColor={ground} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#pillFade)" />
        </Svg>
      </View>
      {end}
    </Reveal>
  );
}
