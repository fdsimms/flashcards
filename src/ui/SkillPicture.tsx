import React, { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, useColorScheme, useWindowDimensions, View, type LayoutChangeEvent, type ScrollViewInstance, type TextInputInstance, type ViewInstance } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { hasThai } from '../core/script';
import { LANGUAGES } from '../reader/languages';
import { aThing, isMany, spotInEnglish, type SeenId, type ThingId } from '../tools/pictureCard/cast';
import { answered, HEIGHT, isSaid, pictureLabel, pictureSaid, pictureText, putIn, WIDTH, wrongTap, type PictureQuestion, type Told } from '../tools/pictureCard/deal';
import { ground, layersOf, markBox, nearestSpot, openIn, pictureFit, pieceOf, ringOn, spotMarks, tapsIn, type Box, type OpenSpot } from '../tools/pictureCard/draw';
import { voiced } from '../tools/phrase';
import type { Said } from '../tools/pictureCard/sentences';
import { useReportTone } from './cardOutcome';
import { AnswerButton } from './AnswerButton';
import { DrillAnswerRow } from './DrillAnswerRow';
import { haptic } from './haptics';
import { Icon, Tappable, Text, TextButton } from './kit';
import { AnswerButtons, RomanOnly, RomanizationProvider } from './Romanization';
import { RoundPlay } from './RoundPlay';
import type { SkillDrillState } from './SkillDrill';
import { ListeningNote } from './SpeakButton';
import { hairline, radius, smooth, space, type, useTheme } from './theme';
import { Falling, Layer } from './tools/PictureView';
import { FootButton } from './tools/PracticeCard';
import type { useAnswerScroll } from './useAnswerScroll';
import type { SkillPicture } from './useSkillPicture';
import type { useSpokenAnswer } from './useSpokenAnswer';

/**
 * A Picture card in Review (src/tools/pictureCard): a picture made of the learner's words, and a few questions about it.
 * What's in the ring is named, or where it is said, aloud or typed, and marked by the learner. A word they only recognize is
 * found in the picture, and a sentence is made true by dragging a piece into it (or tapping the piece, then a place); those
 * the card can tell are right, and a wrong first try counts as a miss however it ends. The rating is the learner's, as on
 * every skill card. The pictures are silly on purpose (cast.ts says why).
 */

type Say = (text: string, speech: string) => void;
type Asked = { kind: 'picture' } & PictureQuestion;

/** The widest a picture gets, on an iPad or a Mac. */
const WIDEST = 520;
/** On a card this short (an iPhone SE's, or any with large text) what's under the picture is set closer. */
const SHORT = 520;
/** Text any larger needs the card's width, so the play button stays under it there. */
const LARGE_TEXT = 1.2;

/** What's been tried on the question on screen. */
interface Tried { face: string | undefined; missed: boolean; told?: Told; /** The piece picked up with a tap, by its place in the tray. */ chosen?: number }

export function PictureFace({ skill, question, picture, say, autoSay, scroll, room, mark }: {
  skill: SkillDrillState;
  question: Asked;
  picture: SkillPicture;
  say: Say;
  /** The answer, said as it shows. */
  autoSay: Say;
  /** The card, and how tall it is: the picture gets smaller where what's under it needs the room. */
  scroll: RefObject<ScrollViewInstance | null>;
  room: number | undefined;
  /** Brings the answer into view where even the smallest picture leaves no room for it. */
  mark: ReturnType<typeof useAnswerScroll>['mark'];
}) {
  const c = useTheme();
  const night = useColorScheme() === 'dark';
  const { face, typing, round } = picture;
  const [last, setTried] = useState<Tried>({ face, missed: false });
  const tried: Tried = last.face === face ? last : { face, missed: false };
  // The piece being dragged, and the place it's over, -1 for none.
  const [drag, setDrag] = useState<{ near: number }>();
  const view = useRef<ViewInstance>(null);
  const frame = useSharedValue<Box>({ x: 0, y: 0, width: 1, height: 1 });

  const { shown } = skill;
  const placing = question.ask === 'build' && !shown;
  const { share, tight, measure, under } = usePictureFit(round, typing, view, scroll, room);
  const { fontScale } = useWindowDimensions();
  const short = !!room && room / fontScale < SHORT;
  const answering = shown && tight;
  const { ref: answerRef, onLayout: bringAnswer } = mark;
  useEffect(() => { if (answering) bringAnswer(); }, [answering, bringAnswer]);
  const standing = useMemo(() => (shown ? answered(question) : question.standing), [question, shown]);
  const fresh = shown && question.ask === 'build' ? question.about : undefined;
  const back = useMemo(() => ground(question.stage, night), [question.stage, night]);
  const layers = useMemo(() => layersOf(standing, fresh, night), [standing, fresh, night]);
  const spots = useMemo(() => (placing ? openIn(standing) : []), [placing, standing]);
  const ring = isSaid(question) || (question.ask === 'find' && shown) ? ringOn(question, skill.picked === 0, night) : undefined;
  const marks = placing ? spotMarks(spots, tried.chosen !== undefined || !!drag, drag?.near) : undefined;
  if (!skill.drill) return null;
  const { language } = skill.drill;
  const { speech } = LANGUAGES[language];
  const said = pictureSaid(language, question);
  if (!said) return null;

  const right = () => {
    haptic.right();
    AccessibilityInfo.announceForAccessibility('Right.');
    skill.pick(tried.missed ? 1 : 0);
    autoSay(voiced(said.everyday), speech);
  };
  const wrong = (told: Told) => {
    haptic.wrong();
    AccessibilityInfo.announceForAccessibility([told.lead, told.text, told.english].filter(Boolean).join(' '));
    setTried({ face, missed: true, told });
  };
  const tap = (id: SeenId) => { if (id === question.about) right(); else wrong(wrongTap(language, question, id)); };
  const put = (piece: number, spot: number) => {
    const at = spots[spot], id = question.tray?.[piece];
    if (!at || !id) return;
    const made = putIn(language, question, id, at);
    if (made === 'right') right(); else wrong(made);
  };
  const pick = (piece: number) => { haptic.select(); setTried({ ...tried, told: undefined, chosen: tried.chosen === piece ? undefined : piece }); };

  return (
    <View style={{ alignSelf: 'stretch', flexGrow: 1, alignItems: 'center', gap: space.m }}>
      <View ref={view} collapsable={false} onLayout={measure} style={{ width: part(share, 1), maxWidth: WIDEST * share, aspectRatio: WIDTH / HEIGHT, borderRadius: radius.l, ...smooth, overflow: 'hidden', borderWidth: hairline, borderColor: c.cards?.edge ?? c.border }}>
        <View accessible accessibilityRole="image" accessibilityLabel={pictureLabel({ ...question, standing })} style={StyleSheet.absoluteFill}>
          <Layer xml={back} />
          {layers.map((l, i) => (l.fresh ? <Falling key={`fresh ${fresh}`} xml={l.svg} /> : <Layer key={i} xml={l.svg} />))}
          {ring ? <Layer xml={ring} /> : null}
          {marks ? <Layer xml={marks} /> : null}
        </View>
        {question.ask === 'find' && !shown ? tapsIn(standing).map(({ id, box }) => <Spot key={id} box={box} label={aThing(id)} onPress={() => tap(id)} />) : null}
        {placing && tried.chosen !== undefined ? spots.map((s, i) => <Spot key={`${s.relation} ${s.of}`} box={markBox(s)} label={spotInEnglish(s.relation, s.of)} onPress={() => put(tried.chosen!, i)} />) : null}
      </View>
      <View style={{ alignSelf: 'stretch', flexGrow: 1, justifyContent: 'center' }}>
        <View ref={answering ? answerRef : undefined} collapsable={false} onLayout={under} style={{ alignItems: 'center', gap: space.s }}>
          {isSaid(question) ? (
            shown ? <HeardAs skill={skill} speech={speech} /> : (
              <View style={{ alignItems: 'center', gap: space.xs }}>
                <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{pictureText(question)}</Text>
                <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{question.ask === 'where' ? `Answer in ${LANGUAGES[language].name} with a whole sentence` : `Answer in ${LANGUAGES[language].name}`}</Text>
              </View>
            )
          ) : <Asking question={question} told={tried.told} picked={shown ? skill.picked : undefined} speech={speech} short={short} />}
          {shown || !isSaid(question) ? <Words said={said} sentence={question.ask === 'where' || question.ask === 'build'} english={shown} speech={speech} say={say} beside={short && fontScale < LARGE_TEXT} /> : null}
          {placing ? (
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.s, alignSelf: 'stretch', zIndex: 1 }}>
              {question.tray?.map((id, i) => (
                <Piece
                  key={id}
                  id={id}
                  night={night}
                  chosen={tried.chosen === i}
                  spots={spots}
                  frame={frame}
                  onTouch={() => view.current?.measureInWindow((x, y, width, tall) => { frame.value = { x, y, width, height: tall }; })}
                  onLift={() => { haptic.lift(); setTried({ ...tried, told: undefined, chosen: undefined }); setDrag({ near: -1 }); }}
                  onNear={(near) => { if (near >= 0) haptic.select(); setDrag({ near }); }}
                  onDrop={(near) => { setDrag(undefined); if (near >= 0) put(i, near); }}
                  onPress={() => pick(i)}
                />
              ))}
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** How much taller the card gets when the keyboard goes, at least. Less than that is the footer's buttons changing. */
const KEYBOARD = 140;

/** How large the picture is, so what's under it fits on the card. It only gets smaller through a round, so it doesn't change size with every answer, until the keyboard goes. */
function usePictureFit(round: string | undefined, typing: boolean, view: RefObject<ViewInstance | null>, scroll: RefObject<ScrollViewInstance | null>, room: number | undefined) {
  const [last, setLast] = useState({ round, room: 0, share: 1, tight: false });
  const fit = last.round === round && room && room - last.room < KEYBOARD ? last : { round, room: room ?? 0, share: 1, tight: false };
  const below = useRef({ width: 0, height: 0 });
  const now = useRef({ fit, room });
  now.current = { fit, room };
  const top = useRef(0);
  const measure = useRef(() => {
    const content = scroll.current?.getInnerViewRef();
    const { width, height } = below.current;
    if (!content || !height) return;
    view.current?.measureLayout(content, (_x, y) => {
      const { fit: was, room: tall } = now.current;
      top.current = y;
      if (!tall) return;
      const { share, tight } = pictureFit(tall, y + space.m + height + space.l, (Math.min(width, WIDEST) * HEIGHT) / WIDTH);
      if (share < was.share || tight !== was.tight) setLast({ round: was.round, room: tall, share: Math.min(share, was.share), tight });
    });
  }).current;
  useEffect(measure, [measure, round, room]);
  // With the keyboard up on a small phone there's room for the picture or for what's over it.
  const hidden = typing && fit.tight;
  useEffect(() => { if (hidden) scroll.current?.scrollTo({ y: top.current - space.s, animated: false }); }, [hidden, scroll]);
  return { share: fit.share, tight: fit.tight, measure, under: (e: LayoutChangeEvent) => { below.current = e.nativeEvent.layout; measure(); } };
}

const part = (n: number, of: number) => `${(n / of) * 100}%` as const;

/** Somewhere to tap in the picture. */
function Spot({ box, label, onPress }: { box: Box; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ position: 'absolute', left: part(box.x, WIDTH), top: part(box.y, HEIGHT), width: part(box.width, WIDTH), height: part(box.height, HEIGHT) }}
    />
  );
}

/** What to do with the word or sentence under it, then what a wrong try was, and how it went. Its room is kept, so what's under it stays where it is. */
function Asking({ question, told, picked, speech, short }: { short: boolean; question: PictureQuestion; told?: Told; /** Once it's over. */ picked?: number; speech: string }) {
  const c = useTheme();
  const line = { ...type.subhead, textAlign: 'center' } as const;
  useReportTone(picked === undefined || picked < 0 ? undefined : picked ? 'warn' : 'good');
  return (
    <View accessibilityLiveRegion="polite" style={{ minHeight: !short && picked === undefined ? 48 : undefined, alignItems: 'center', justifyContent: 'center' }}>
      {picked !== undefined ? (picked < 0 ? null : <Text style={{ ...type.headline, color: picked ? c.textSecondary : c.goodInk, textAlign: 'center' }}>{picked ? 'Right, but not on the first try.' : 'Right.'}</Text>)
        : !told ? <Text style={{ ...line, color: c.textSecondary }}>{pictureText(question)}</Text> : (
          <>
            <Text style={{ ...line, ...(told.text && hasThai(told.text) ? { lineHeight: 26 } : null), color: c.danger }}>
              {told.lead}{told.text ? <Text accessibilityLanguage={speech} style={{ fontWeight: '700' }}>{` ${told.text}`}</Text> : told.english ? ` ${told.english}.` : ''}
            </Text>
            {told.text && told.roman ? <RomanOnly><Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{told.roman}</Text></RomanOnly> : null}
            {told.text && told.english ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{told.english}</Text> : null}
          </>
        )}
    </View>
  );
}

/** What the phone heard, or what was typed, and whether that's the answer. Only a suggestion: the learner marks it. */
function HeardAs({ skill, speech }: { skill: SkillDrillState; speech: string }) {
  const c = useTheme();
  useReportTone(!skill.heard ? undefined : skill.heard.right ? 'good' : 'bad');
  if (!skill.heard) return null;
  const { text, right, typed } = skill.heard;
  return (
    <View style={{ alignItems: 'center', gap: 2 }}>
      <Text style={{ ...type.headline, color: right ? c.goodInk : c.danger, textAlign: 'center' }}>{right ? 'Right.' : 'Not quite.'}</Text>
      {right ? null : <Text accessibilityLanguage={speech} style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`${typed ? 'You typed' : 'Heard'}: ${text || 'nothing'}`}</Text>}
    </View>
  );
}

/** The word or the sentence, with its sound and romanization, and its English once the question is answered. */
function Words({ said, sentence, english, speech, say, beside }: { /** The play button goes beside the words, to leave the picture more room. */ beside: boolean; said: Said; sentence: boolean; english: boolean; speech: string; say: Say }) {
  const c = useTheme();
  const { text, roman } = said.everyday;
  return (
    <View style={{ flexDirection: beside ? 'row' : 'column', alignItems: 'center', gap: beside ? space.m : space.s }}>
      <View style={{ alignItems: 'center', gap: 2, flexShrink: 1 }}>
        <Text selectable accessibilityLanguage={speech} maxFontSizeMultiplier={1.5} style={{ ...(sentence ? type.cardBack : type.cardFront), color: c.text, textAlign: 'center' }}>{text}</Text>
        {roman ? <RomanOnly><Text selectable style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{roman}</Text></RomanOnly> : null}
        {english ? <Text selectable style={{ ...type.callout, color: c.textBody, textAlign: 'center' }}>{said.english}</Text> : null}
      </View>
      <AnswerButtons play={<RoundPlay label={sentence ? 'Play the sentence' : 'Play the word'} onPress={() => say(voiced(said.everyday), speech)} />} romanized={!!roman} />
    </View>
  );
}

/** How much larger a piece is while it's held, and how far over the finger. */
const HELD = 0.3;
const OVER = 26;
const BACK = { damping: 18, stiffness: 240, mass: 1 } as const;

/**
 * One of the pieces to put in the picture. Its drawing follows the finger, a little above it, and goes to the nearest open
 * place when it's let go, or back. A tap picks it up instead, for a tap on a place.
 */
function Piece({ id, night, chosen, spots, frame, onTouch, onLift, onNear, onDrop, onPress }: {
  id: ThingId;
  night: boolean;
  chosen: boolean;
  spots: readonly OpenSpot[];
  /** Where the picture is on the screen, measured as a finger lands. */
  frame: SharedValue<Box>;
  onTouch: () => void;
  onLift: () => void;
  onNear: (spot: number) => void;
  onDrop: (spot: number) => void;
  onPress: () => void;
}) {
  const c = useTheme();
  const xml = useMemo(() => pieceOf(id, night), [id, night]);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const held = useSharedValue(0);
  const near = useSharedValue(-1);
  const size = useSharedValue({ width: 0, height: 0 });
  // The gesture's callbacks reach JS through these, so they act on the card as it is now.
  const latest = useRef({ onTouch, onLift, onNear, onDrop });
  latest.current = { onTouch, onLift, onNear, onDrop };
  const touched = () => latest.current.onTouch();
  const lifted = () => latest.current.onLift();
  const nearing = (spot: number) => latest.current.onNear(spot);
  const dropped = (spot: number) => latest.current.onDrop(spot);
  const pan = usePanGesture({
    // Soon enough that the card doesn't scroll instead, and late enough for a tap.
    minDistance: 3,
    onBegin: () => { scheduleOnRN(touched); },
    onActivate: () => {
      held.value = withTiming(1, { duration: 120 });
      scheduleOnRN(lifted);
    },
    onUpdate: (e) => {
      // The middle of the drawing goes over the finger, wherever on the piece it landed.
      x.value = e.x - size.value.width / 2;
      y.value = e.y - size.value.height / 2 - OVER;
      const { x: left, y: top, width } = frame.value, scale = WIDTH / width;
      const at = nearestSpot(spots, { x: (e.absoluteX - left) * scale, y: (e.absoluteY - OVER - top) * scale });
      if (at === near.value) return;
      near.value = at;
      scheduleOnRN(nearing, at);
    },
    onFinalize: (e) => {
      if (!held.value) return;
      const at = e.canceled ? -1 : near.value;
      near.value = -1;
      held.value = withTiming(0, { duration: 160 });
      x.value = withSpring(0, BACK);
      y.value = withSpring(0, BACK);
      scheduleOnRN(dropped, at);
    },
  });
  const over = useAnimatedStyle(() => ({ zIndex: held.value ? 1 : 0 }));
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }, { scale: 1 + held.value * HELD }] }));
  return (
    <GestureDetector gesture={pan}>
      <Reanimated.View onLayout={(e) => { const { width, height } = e.nativeEvent.layout; size.value = { width, height }; }} style={[{ flex: 1, maxWidth: 108 }, over]}>
        <Tappable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={aThing(id)}
          accessibilityHint={`Then pick where ${isMany(id) ? 'they go' : 'it goes'}`}
          accessibilityState={{ selected: chosen }}
          scaleTo={0.97}
          style={{ height: 80, alignItems: 'center', justifyContent: 'center', borderRadius: radius.l, ...smooth, backgroundColor: chosen ? c.accentFill : c.fill, borderWidth: 2, borderColor: chosen ? c.accentInk : 'transparent' }}
        >
          <Reanimated.View pointerEvents="none" style={[{ width: 64, height: 64 }, moving]}><SvgXml xml={xml} width="100%" height="100%" /></Reanimated.View>
        </Tappable>
      </Reanimated.View>
    </GestureDetector>
  );
}

/** Under the card until it's answered: Say it and Type it for what's said, over Show answer. What's tapped or put in has only Show answer, then Next. */
export function PictureFooter({ skill, picture, spoken, sayAnswer, onFinished }: {
  skill: SkillDrillState;
  picture: SkillPicture;
  spoken: ReturnType<typeof useSpokenAnswer>;
  /** Says the answer as it shows. */
  sayAnswer: () => void;
  onFinished: () => void;
}) {
  const [text, setText] = useState('');
  const input = useRef<TextInputInstance>(null);
  const { question, drill } = skill;
  if (question?.kind !== 'picture' || !drill) return null;
  const { speech, name } = LANGUAGES[drill.language];
  if (!isSaid(question)) {
    if (!skill.shown) return <TextButton label="Show answer" onPress={() => { haptic.select(); skill.pick(-1); sayAnswer(); }} style={{ alignSelf: 'center' }} />;
    return <FootButton label={skill.results.length + 1 >= skill.total ? 'See how you did' : 'Next'} onPress={() => { haptic.select(); if (skill.mark(!!skill.checked)) onFinished(); }} />;
  }
  if (spoken.listening) {
    return (
      <View style={{ gap: space.s }}>
        <ListeningNote spoken={spoken} language={name} />
        <View style={{ flexDirection: 'row' }}><AnswerButton kind="again" label="Stop" accessibilityLabel="Stop listening" onPress={() => spoken.stop()} /></View>
      </View>
    );
  }
  if (picture.typing) {
    const check = () => { if (text.trim()) { skill.heardAnswer(text.trim(), true); sayAnswer(); } };
    return (
      <View style={{ gap: space.s }}>
        <TextButton label="Cancel" onPress={() => { haptic.select(); picture.closeTyping(); }} style={{ alignSelf: 'center' }} />
        <DrillAnswerRow input={input} compact label="Your answer" placeholder="Type the answer" value={text} onChangeText={setText} onSubmit={check} keyboardLanguage={speech} button={{ label: 'Check', onPress: check, disabled: !text.trim() }} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.s }}>
      <ListeningNote spoken={spoken} language={name} />
      <TextButton label="Show answer" onPress={() => { haptic.select(); skill.show(); sayAnswer(); }} style={{ alignSelf: 'center' }} />
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {spoken.available ? <FootButton label="Say it" variant="speak" icon="mic.fill" onPress={() => void spoken.start()} style={{ flex: 1 }} /> : null}
        <FootButton label="Type it" variant="write" onPress={() => { haptic.select(); picture.openTyping(); }} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

/** Everything the round asked, with how each went, on the card's back once it's done. */
export function PictureAnswers({ skill, say, romanShown }: { skill: SkillDrillState; say: Say; /** Settings, Show romanization and translation. */ romanShown: boolean }) {
  const c = useTheme();
  const { drill } = skill;
  if (drill?.step.group !== 'picture') return null;
  const { speech } = LANGUAGES[drill.language];
  return (
    <RomanizationProvider always={romanShown} face="answers">
      <View style={{ alignSelf: 'stretch', gap: space.m }}>
        {skill.asked.map(({ question, right }, i) => {
          const said = question.kind === 'picture' ? pictureSaid(drill.language, question) : undefined;
          if (!said) return null;
          const { text, roman } = said.everyday;
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <View accessible accessibilityLabel={right ? 'Right' : 'Missed'}><Icon name={right ? 'checkmark.circle.fill' : 'xmark.circle.fill'} size={20} color={right ? c.countDue : c.danger} /></View>
              <View style={{ flex: 1 }}>
                <Text selectable accessibilityLanguage={speech} style={{ ...type.body, ...(hasThai(text) ? { lineHeight: 28 } : null), fontWeight: '600', color: c.text }}>{text}</Text>
                {roman ? <RomanOnly><Text selectable style={{ ...type.footnote, color: c.textSecondary }}>{roman}</Text></RomanOnly> : null}
                <Text selectable style={{ ...type.footnote, color: c.textSecondary }}>{said.english}</Text>
              </View>
              <RoundPlay label={`Play ${text}`} onPress={() => say(voiced(said.everyday), speech)} />
            </View>
          );
        })}
      </View>
    </RomanizationProvider>
  );
}
