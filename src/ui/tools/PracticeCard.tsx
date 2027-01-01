import React, { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type ScrollViewInstance } from 'react-native';
import type { RatingValue } from '../../core/scheduler';
import type { Repo } from '../../db/repo';
import type { Phrase } from '../../tools/phrase';
import { AnswerButton } from '../AnswerButton';
import { useChoiceGap } from '../AnswerChoice';
import { Real, useGhost, WAITING } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Text, TextButton } from '../kit';
import { Reveal } from '../motion';
import { PLAY_BUTTON_CLEARANCE, PlayButton, playButtonScrollInsets } from '../PlayButton';
import { PlayCircle } from '../PlayCircle';
import { FOOTER_BUTTON_HEIGHT } from '../ReviewFooter';
import { SwipeCard, type CardMotion } from '../SwipeCard';
import { hairline, space, type, usePaper, useTheme } from '../theme';
import { useSoundingButton, type PlaySound } from '../useSoundingButton';
import { AnswerContent, Status, type Answer } from './ToolScreen';
import type { ListenCheck } from './Listen';
import { MarkCorrect } from '../MarkCorrect';
import { READABLE_WIDTH } from '../../core/wide';
import { useRomanFace } from '../Romanization';
import { useAnswerScroll } from '../useAnswerScroll';

/**
 * A Practice tool built like Review's card: one sheet that fills the space between the header and
 * the buttons, the question in the middle, tapped to show the answer, which opens under it past a
 * divider. The footer is the tool's own (`MarkButtons` once the answer shows). Missed it and Got
 * it are swiped like Again and Good (SwipeCard), but a mark is never a rating: nothing here
 * reaches FSRS (tests/tools/noGrading.test.ts).
 */

/** SwipeCard's two directions: Again (left) and Good (right), read here as Missed it and Got it. */
const MARKS: RatingValue[] = [1, 3];

export function PracticeCard({ questionKey, typing = false, keepKeyboard = false, cardKey, swipe, motion, onMark, onTap, onPlay, speech, waiting = Infinity, progress, unfinished, front, back }: {
  /** Names the question: each new one fades in. */
  questionKey: string;
  /** The front holds an answer box: it isn't mounted again for each question, which would drop the keyboard. */
  typing?: boolean;
  /** An answer box outside the card has the keyboard: a tap on the card leaves it up. */
  keepKeyboard?: boolean;
  /** Names what a swipe would mark: it changes when the card's state does, so a swipe landing late is dropped. */
  cardKey: string;
  /** Whether a sideways drag marks the question (the swipe setting, with the answer showing). */
  swipe: boolean;
  /** Set by the card; call `motion.current?.flash(...)` when a button marks, as Review does. */
  motion: React.MutableRefObject<CardMotion | null>;
  onMark: (right: boolean) => void;
  /** A tap anywhere on the card shows the answer; none once it's showing. */
  onTap?: () => void;
  /** The corner's play button, present once there is an answer to hear. */
  onPlay?: PlaySound;
  /** The language's voice, for the gear beside the play button. */
  speech?: string;
  /** How many questions come after this one, for the pile under it on the table. A drill with no end always has another. */
  waiting?: number;
  /** Over the card: how far the round has got (`RoundProgress`). */
  progress?: React.ReactNode;
  /** More of the question is still to answer, so a right first part doesn't turn the card green yet. */
  unfinished?: boolean;
  front: React.ReactNode;
  /** The answer, under a divider; none until it's shown. */
  back?: React.ReactNode;
}) {
  // Romanization opened on the last question closes on this one.
  useRomanFace(questionKey);
  const paper = usePaper();
  const scroll = useRef<ScrollViewInstance>(null);
  const answerScroll = useAnswerScroll(scroll, questionKey, !!back, space.xl);
  return (
    <View style={{ flex: 1 }}>
      {progress ? <View style={{ paddingHorizontal: space.xl, paddingTop: space.s }}>{progress}</View> : null}
      <SwipeCard unfinished={unfinished} waiting={waiting} top={progress ? space.m : undefined} enabled={swipe} cardKey={cardKey} shown={MARKS} motion={motion} onRate={async (r) => onMark(r === 3)} words={{ right: 'Got it', left: 'Missed it' }}>
        {/* Not an accessibility element itself: the card's text stays readable, and Show answer is the control VoiceOver uses. */}
        <Pressable accessible={false} disabled={!onTap} onPress={() => { haptic.select(); onTap?.(); }} style={{ flex: 1 }}>
          <ScrollView
            ref={scroll}
            {...answerScroll.scrollProps}
            scrollIndicatorInsets={playButtonScrollInsets(!!onPlay)}
            keyboardShouldPersistTaps={keepKeyboard ? 'always' : 'handled'}
            contentContainerStyle={{ padding: space.xl, paddingBottom: onPlay ? PLAY_BUTTON_CLEARANCE : space.xl, gap: space.xl, flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}
          >
            <Reveal key={typing ? 'typing' : questionKey} rise={6} duration={140}>{front}</Reveal>
            {back ? (
              <Reveal rise={14} style={{ gap: space.xl }}>
                {/* Not `border`: the card takes a tint while it's swiped, and `border` is too close to a dark tinted card to show. */}
                <View {...answerScroll.mark} style={{ height: hairline, backgroundColor: paper.textTertiary, opacity: 0.6 }} />
                {back}
              </Reveal>
            ) : null}
          </ScrollView>
        </Pressable>
      </SwipeCard>
      {onPlay ? <PlayButton onPlay={onPlay} speech={speech} /> : null}
    </View>
  );
}

/** The footer once the answer shows: Missed it and Got it, Review's Again and Good. */
export function MarkButtons({ onMark }: { onMark: (right: boolean) => void }) {
  return (
    <Reveal rise={6} style={{ flexDirection: 'row', gap: space.s }}>
      <AnswerButton kind="again" label="Missed it" onPress={() => onMark(false)} />
      <AnswerButton kind="good" label="Got it" onPress={() => onMark(true)} />
    </Reveal>
  );
}

/** A button at a tool's foot, as tall as Missed it and Got it, so the card keeps its size as one takes the other's place. */
export function FootButton({ style, ...props }: React.ComponentProps<typeof Button>) {
  return <Button {...props} style={[{ minHeight: FOOTER_BUTTON_HEIGHT }, style]} />;
}

/**
 * The footer of a quiz: the choices, then Next once it's answered. Until then its room is kept, so the choices
 * don't jump up under the finger when it appears. `giveUp` (I don't know) is a small pill in that room: quieter
 * than the choices, so it isn't taken for one. A quiz without it has no Show answer, since a choice is the answer.
 */
export function PickFooter({ answered, next = 'Next', busy, onNext, giveUp, check, children }: {
  answered: boolean;
  /** What the button says (See how you did, at a round's end). */
  next?: string;
  /** The button is working (saving that the round is done). */
  busy?: boolean;
  onNext: () => void;
  giveUp?: { label: string; onPress: () => void };
  /**
   * In Next's place until it's answered, for an answer that's typed: its Check. null while the keyboard is up, where
   * its return key checks and the card keeps the room (Review's `typingUp`): with both, the card cut off the word.
   */
  check?: React.ReactNode;
  children: React.ReactNode;
}) {
  const gap = useChoiceGap();
  return (
    <View style={{ gap }}>
      {children}
      {answered ? <FootButton label={next} busy={busy} onPress={onNext} /> : check !== undefined ? check : (
        <View style={{ minHeight: FOOTER_BUTTON_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
          {giveUp ? <TextButton label={giveUp.label} onPress={giveUp.onPress} /> : null}
        </View>
      )}
    </View>
  );
}

/** Whether swiping marks a question: the swipe setting Review's cards follow, read once. */
export function useSwipeSetting(repo: Repo): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => { repo.swipeToRate().then(setOn, () => setOn(false)); }, [repo]);
  return on;
}

/** The footer of a tool you answer by saying it: Show answer, then Missed it and Got it, or Next after a miss that keeps its rule up. */
export function SayFooter({ shown, missed, onShow, onNext, onMark }: { shown: boolean; missed: boolean; onShow: () => void; onNext: () => void; onMark: (right: boolean) => void }) {
  if (!shown) return <FootButton label="Show answer" onPress={onShow} />;
  if (missed) return <FootButton label="Next" onPress={onNext} />;
  return <MarkButtons onMark={onMark} />;
}

/**
 * A listening question: a large play button to hear it again, what's asked, what to do, and the tool's answer
 * field under them. Once it's `answered` the button is a small one beside the wave, to leave the card's room to
 * what was right.
 */
export function ListenPrompt({ label, question, hint, onPlay, loading, wave, beside, answered, children }: {
  /** What the button plays, for VoiceOver ("Play the word again"). */
  label: string;
  question?: string;
  hint?: string;
  onPlay: PlaySound;
  /** The question's sound, which plays by itself, hasn't arrived (`useSoundWait`). A tap's wait shows without this. */
  loading?: boolean;
  /** A sound wave by the button, for a word heard rather than a time or an amount. */
  wave?: boolean;
  /** The button beside the wave before it's answered too, where the card has little room. */
  beside?: boolean;
  answered?: boolean;
  children?: React.ReactNode;
}) {
  const c = useTheme();
  const button = useSoundingButton();
  const small = answered || beside;
  return (
    <View style={{ gap: space.l }}>
      <View style={{ alignItems: 'center', justifyContent: 'center', ...(small ? { flexDirection: 'row', gap: space.l } : { gap: space.xl }) }}>
        {wave ? <SoundWave /> : null}
        <PlayCircle size={small ? 'bar' : 'large'} playing={button.playing} loading={loading || button.loading} onPress={() => button.tap(onPlay)} accessibilityLabel={button.playing ? 'Pause' : label} />
      </View>
      {answered || !(question || hint) ? null : (
        <View style={{ alignItems: 'center', gap: space.xs }}>
          {question ? <Real><Text style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{question}</Text></Real> : null}
          {hint ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{hint}</Text> : null}
        </View>
      )}
      {children}
    </View>
  );
}

/** What a listening check came to, under the card's divider: right, or what it was; then how it's said, with the rule after a miss. */
export function ListenBack({ right, wrong, answer, rule, onPlay, listen }: { right: boolean; wrong: string; answer: Answer; rule: string | undefined; onPlay: (p: Phrase) => void; /** The check, for Mark correct on a wrong answer. */ listen?: Pick<ListenCheck, 'verdict' | 'markCorrect'> }) {
  const marked = !!listen?.verdict?.marked;
  return (
    <View style={{ gap: space.m }}>
      <View style={{ alignItems: 'center' }}>{marked ? <Status tone="good">Marked correct.</Status> : right ? <Status tone="good">Right.</Status> : <Status tone="bad">{wrong}</Status>}</View>
      {listen && (marked || !right) ? <MarkCorrect marked={marked} onMark={listen.markCorrect} /> : null}
      <AnswerContent centered answer={answer} rule={right ? undefined : rule} onPlay={onPlay} />
    </View>
  );
}

/** The footer of a listening tool: Check, then Next, with Try again beside it after a miss. */
export function ListenFooter({ verdict, canCheck, onCheck, onRetry, onNext }: { verdict: { right: boolean } | null; canCheck: boolean; onCheck: () => void; onRetry: () => void; onNext: () => void }) {
  if (!verdict) return <FootButton label="Check" onPress={onCheck} disabled={!canCheck} />;
  if (verdict.right) return <FootButton label="Next" onPress={onNext} />;
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <FootButton variant="secondary" label="Try again" style={{ flex: 1 }} onPress={onRetry} />
      <FootButton label="Next" style={{ flex: 1 }} onPress={onNext} />
    </View>
  );
}

/** A still sound wave: bars of uneven height, by a play button. Decorative. */
const WAVE = [14, 26, 40, 30, 46, 22, 34, 50, 28, 38, 18, 30, 12];
function SoundWave() {
  const c = useTheme();
  const waiting = !!useGhost();
  return (
    <View accessible={false} importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 54, opacity: waiting ? WAITING : 1 }}>
      {WAVE.map((h, i) => <View key={i} style={{ width: 5, height: h, borderRadius: 3, backgroundColor: c.chart }} />)}
    </View>
  );
}
