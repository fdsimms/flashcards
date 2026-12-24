import React, { useEffect, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type RefObject } from 'react';
import { ScrollView, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance, type ViewInstance } from 'react-native';
import { cardScrolls, clampScroll, heldAfter, litPart, WORD_PART, type CardPart, type HeldPart } from '../core/cardParts';
import { Chip } from './kit';
import { Reveal, useReduceMotion } from './motion';
import { MIN_TAP, radius, space } from './theme';
import type { useAnswerScroll } from './useAnswerScroll';
import { useFlash } from './useFlash';
import type { useKeyboardScroll } from './useKeyboardScroll';

/** Above a part that's been scrolled to, so its heading isn't against the card's edge. */
const ABOVE = space.l;
/** How long a part stays tinted once it's scrolled to (ms). */
const HOLD = 350;

type Shown = { lit: string | undefined; scrolls: boolean };

/**
 * Where a card's parts are and which one is on screen. It's kept out of React state on purpose: the lit pill follows the
 * scroll, and only the pills (`JumpPills`) should draw again for it, never the whole review screen.
 */
export class CardJump {
  private views = new Map<string, { view: ViewInstance; flash: () => void }>();
  private tops = new Map<string, number>();
  private place = { y: 0, view: 0, content: 0 };
  private held: HeldPart | undefined;
  private shown: Shown = { lit: undefined, scrolls: false };
  private listeners = new Set<() => void>();

  constructor(private scroll: RefObject<ScrollViewInstance | null>) {}

  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  current = () => this.shown;

  private show(next: Shown) {
    if (next.lit === this.shown.lit && next.scrolls === this.shown.scrolls) return;
    this.shown = next;
    this.listeners.forEach((l) => l());
  }

  private update() {
    this.show({ lit: this.held?.key ?? litPart([...this.tops].map(([key, top]) => ({ key, top })), this.place), scrolls: cardScrolls(this.place) });
  }

  /**
   * Measured against what the card scrolls, since a part's own layout only says where it is in the box around it. Run whenever a
   * part or the card's content changes size, and what's found is kept: an answer needn't come back at once, so a tap uses the last one.
   */
  measure = () => {
    const content = this.scroll.current?.getInnerViewRef();
    if (!content) return;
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

  /** A new card, or the question again: at the top, with nothing chosen. */
  reset() { this.held = undefined; this.place.y = 0; this.update(); }
  /** A drag takes over from a scroll still on its way. */
  dragged = () => { this.held = undefined; };
  scrolled = (y: number) => { this.place.y = y; this.held = heldAfter(this.held, y); this.update(); };
  sized = (view: number) => { this.place.view = view; this.update(); };
  filled = (content: number) => { this.place.content = content; this.measure(); };

  go(key: string, animated: boolean) {
    const top = this.tops.get(key);
    if (top === undefined) return;
    // The word goes to the very top, with the question over it.
    const target = key === WORD_PART ? 0 : clampScroll(top - ABOVE, this.place.view, this.place.content);
    this.held = heldAfter({ key, target, arrived: false }, this.place.y);
    this.update();
    this.scroll.current?.scrollTo({ y: target, animated });
    if (key !== WORD_PART) this.views.get(key)?.flash();
  }
}

/**
 * Review's pills that scroll the card to a part of its answer (`cardParts`). `scrollProps` go on the card's ScrollView in place of
 * `useKeyboardScroll`'s and `useAnswerScroll`'s, which it runs too; `jump` goes to `CardBack` and `JumpPills`.
 * `face` is the card and side showing, so another starts at its top.
 */
export function useCardJump(face: string, keyboard: ReturnType<typeof useKeyboardScroll>, answer: ReturnType<typeof useAnswerScroll>) {
  const ref = keyboard.scrollProps.ref;
  const jump = useMemo(() => new CardJump(ref), [ref]);
  useLayoutEffect(() => { jump.reset(); }, [jump, face]);
  return {
    jump,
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

/**
 * The pills in Review's footer, over the Last answer line: one for each part of the answer, the one on screen lit. The footer keeps their
 * room (`ReviewFooter`'s `twoRows`), so they come and go without moving the card. None on a card that fits without scrolling.
 */
export function JumpPills({ jump, parts, onGo }: { jump: CardJump; parts: readonly CardPart[]; onGo: (key: string, animated: boolean) => void }) {
  const { lit, scrolls } = useSyncExternalStore(jump.subscribe, jump.current);
  const reduce = useReduceMotion();
  const row = useRef<ScrollViewInstance>(null);
  const room = useRef({ view: 0, content: 0 });
  const pills = useRef(new Map<string, { x: number; width: number }>());
  // The lit pill stays in view when there are more than fit across the phone.
  useEffect(() => {
    const pill = lit === undefined ? undefined : pills.current.get(lit);
    if (pill) row.current?.scrollTo({ x: clampScroll(pill.x - (room.current.view - pill.width) / 2, room.current.view, room.current.content), animated: !reduce });
  }, [lit, reduce]);
  if (parts.length < 2 || !scrolls) return null;
  return (
    <Reveal rise={0} style={{ marginHorizontal: -space.l }}>
      <ScrollView
        ref={row}
        horizontal
        showsHorizontalScrollIndicator={false}
        accessibilityLabel="Parts of this card"
        onLayout={(e) => { room.current.view = e.nativeEvent.layout.width; }}
        onContentSizeChange={(width) => { room.current.content = width; }}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l, minHeight: MIN_TAP, alignItems: 'center' }}
      >
        {parts.map((p) => (
          <View key={p.key} onLayout={(e) => { pills.current.set(p.key, { x: e.nativeEvent.layout.x, width: e.nativeEvent.layout.width }); }}>
            <Chip label={p.label} selected={p.key === (lit ?? WORD_PART)} accessibilityLabel={`Go to ${p.label}`} onPress={() => onGo(p.key, !reduce)} />
          </View>
        ))}
      </ScrollView>
    </Reveal>
  );
}
