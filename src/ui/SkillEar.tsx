import React, { useEffect, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { sounding } from '../core/sounding';
import { READABLE_WIDTH } from '../core/wide';
import { answerInKey, answerText, askedText, compareSound, earRight, firstWrong, keyText, mixUpText, questionSound, stepOf, stepSound, type EarTrainingQuestion } from '../tools/earTraining/questions';
import { stairName, stairsFor } from '../tools/earTraining/stairs';
import { DrillScore, MissedRow, NothingLeftToAsk } from './DrillScore';
import { EarStairs, NumberBox, type EarMark } from './EarStairs';
import { haptic } from './haptics';
import { Text, TextButton } from './kit';
import { Reveal } from './motion';
import { PlayPill } from './PlayButton';
import { FOOTER_BUTTON_HEIGHT } from './ReviewFooter';
import { RoundProgress } from './RoundProgress';
import type { SkillDrillState } from './SkillDrill';
import { radius, smooth, space, type, useTheme } from './theme';
import { ListenPrompt, PickFooter } from './tools/PracticeCard';
import { Status } from './tools/ToolScreen';
import { useAnswerScroll } from './useAnswerScroll';
import type { useDrillSound } from './useDrillSound';
import { useEarSound } from './useEarSound';

/**
 * An ear training card in Review (src/tools/earTraining): chords set a key, a chord or a note plays, and it's named by
 * tapping its step on the staircase at the foot of the card. A tap is only marked in the drill: the rating is the
 * learner's, as on every skill card.
 */

/** Under this window height the stairs are lower and the play button goes beside the wave before it's answered too, so a small phone's card has room for both. */
const SHORT_WINDOW = 740;
/** The least room the question needs over the stairs, at the text's normal size. With less, they scroll together. */
const QUESTION_ROOM = 150;

type Drilled = { skill: SkillDrillState };

/** What the question plays, for its play button: "the chord", "the notes". */
const whatPlays = (q: EarTrainingQuestion): string => `the ${q.mode === 'chords' ? 'chord' : 'note'}${q.answer.length > 1 ? 's' : ''}`;

export function EarCard({ skill, revealed, sound, chip }: Drilled & { revealed: boolean; /** Review's rules for a sound that plays by itself. */ sound: ReturnType<typeof useDrillSound>; chip: React.ReactNode }) {
  const audio = useEarSound();
  const { play, ready, drop } = audio;
  const { auto, dropHeld } = sound;
  const question = skill.question?.kind === 'ear' ? skill.question : undefined;
  const asked = skill.done ? undefined : question;
  const next = skill.next?.kind === 'ear' ? skill.next : undefined;
  // Each asking is an object of its own, one that comes round again included, so this runs once for each.
  useEffect(() => {
    if (!asked) return;
    void ready([asked, ...(next ? [next] : [])].map(questionSound));
    if (!skill.shown) auto(() => void play(questionSound(asked), { wait: true }));
    return () => { drop(); dropHeld(); };
  }, [asked]); // eslint-disable-line react-hooks/exhaustive-deps
  const tapped = (make: () => Parameters<typeof play>[0]) => { dropHeld(); return play(make()); };
  if (skill.allDone) return <NothingLeftToAsk chip={chip} />;
  if (!question) return null;
  if (revealed && skill.done) return <EarScore skill={skill} chip={chip} onPlay={(q) => tapped(() => questionSound(q))} />;
  return (
    <EarFace
      skill={skill}
      question={question}
      chip={chip}
      loading={audio.loading}
      failed={audio.failed}
      tapToHear={!sound.playsAlone}
      onPlay={(make) => tapped(make)}
    />
  );
}

function EarFace({ skill, question: q, chip, loading, failed, tapToHear, onPlay }: Drilled & {
  question: EarTrainingQuestion;
  chip: React.ReactNode;
  loading: boolean;
  /** The latest sound asked for couldn't be made. */
  failed: boolean;
  /** Questions don't play by themselves here. */
  tapToHear: boolean;
  onPlay: (make: () => ReturnType<typeof questionSound>) => Promise<void>;
}) {
  const c = useTheme();
  const { height, fontScale } = useWindowDimensions();
  const short = height < SHORT_WINDOW;
  const [room, setRoom] = useState(Infinity);
  const scroll = useRef<ScrollViewInstance>(null);
  const answerScroll = useAnswerScroll(scroll, `${q.n} ${skill.results.length}`, skill.shown, space.l);
  const { given, shown } = skill;
  const several = q.answer.length > 1;
  const right = earRight(q, given);
  const place = firstWrong(q, given);
  const picked = place >= 0 ? given[place] : undefined;
  const mixUp = picked && mixUpText(q.answer[place], picked);
  const marks: Record<string, EarMark> | undefined = several || !shown ? undefined : { ...(picked ? { [picked]: 'wrong' } : {}), [q.answer[0]]: 'right' };
  const problem = failed ? "Couldn't play that. Your iPhone may be out of storage." : undefined;
  const together = room - stairsFor(q.mode, stepOf(q), 0, short).height < QUESTION_ROOM * fontScale;
  const pick = (label: string) => {
    const now = [...given, label];
    if (now.length < q.answer.length) haptic.select();
    else if (earRight(q, now)) haptic.right();
    else haptic.wrong();
    skill.give(label);
  };
  const stairs = (
    <>
      <EarStairs mode={q.mode} step={stepOf(q)} short={short} answered={shown} marks={marks} onPick={pick} onHear={(s) => void onPlay(() => stepSound(q, s))} />
      {/* Its room is kept before the answer, or the stairs would move up when it comes. */}
      <Text accessibilityElementsHidden={!shown} importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'} style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center', opacity: shown ? 1 : 0 }}>Tap a step to hear it.</Text>
    </>
  );
  return (
    // The stairs keep their place from the question to its answer: what's over them scrolls when it doesn't fit.
    <View onLayout={(e) => setRoom(e.nativeEvent.layout.height)} style={{ flex: 1, paddingHorizontal: space.xl, paddingVertical: short ? space.m : space.xl, gap: short ? space.s : space.m, width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
      <ScrollView ref={scroll} {...answerScroll.scrollProps} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', gap: short ? space.s : space.l, paddingBottom: space.s }}>
        <View style={{ alignItems: 'center', gap: short ? space.s : space.m }}>
          {chip}
          <View style={{ alignSelf: 'stretch' }}><RoundProgress results={skill.results} total={skill.total} at={skill.results.length} /></View>
        </View>
        <ListenPrompt
          wave
          beside={several || short}
          answered={shown}
          label={`Play ${whatPlays(q)} again`}
          question={askedText(q)}
          hint={[keyText(q), problem ?? (tapToHear ? `Tap the play button to hear ${whatPlays(q)}.` : '')].filter(Boolean).join('\n')}
          loading={!shown && loading}
          onPlay={() => onPlay(() => questionSound(q))}
        />
        {several ? <Places question={q} given={given} shown={shown} /> : null}
        {shown ? (
          <Reveal rise={6} duration={140} style={{ gap: space.m }}>
            <View {...answerScroll.mark} style={{ height: 1, backgroundColor: c.textTertiary, opacity: 0.6 }} />
            {right ? <Status tone="good">Right.</Status> : <Status tone="bad">{`Incorrect. It was ${answerText(q.answer)}.`}</Status>}
            {mixUp ? <Text style={{ ...type.subhead, color: c.textBody }}>{mixUp}</Text> : null}
            {picked ? <TextButton label={`Hear ${picked}, then ${q.answer[place]}`} onPress={() => { sounding.press('compare'); void onPlay(() => compareSound(q, picked, place)); }} style={{ alignSelf: 'flex-start' }} /> : null}
            {problem ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{problem}</Text> : null}
          </Reveal>
        ) : null}
        {together ? stairs : null}
      </ScrollView>
      {together ? null : stairs}
    </View>
  );
}

/** A run of several's places, filled as its steps are tapped: once it's answered, the ones picked wrong are struck out, and after I don't know they hold the answer. */
function Places({ question: q, given, shown }: { question: EarTrainingQuestion; given: readonly string[]; shown: boolean }) {
  const c = useTheme();
  const labels = shown && !given.length ? q.answer : given;
  const names = labels.map((label) => stairName({ label, semitones: 0 })).join(', ');
  const left = q.answer.length - given.length;
  const said = shown ? (given.length ? `You picked ${names}` : names) : [given.length ? `Picked so far: ${names}.` : '', `${left} ${given.length ? 'more ' : ''}to pick.`].filter(Boolean).join(' ');
  return (
    <View accessible accessibilityLabel={said} style={{ flexDirection: 'row', gap: space.s }}>
      {q.answer.map((answer, i) => {
        const wrong = shown && labels[i] !== answer;
        return (
          <View key={i} style={{ flex: 1, height: 44, borderRadius: radius.m, ...smooth, backgroundColor: labels[i] ? undefined : c.fill }}>
            {labels[i]
              ? <NumberBox label={labels[i]} bright={!wrong} wrong={wrong} corner={radius.m} />
              : i === given.length ? <View style={{ flex: 1, borderRadius: radius.m, ...smooth, borderWidth: 2, borderColor: c.text }} /> : null}
          </View>
        );
      })}
    </View>
  );
}

/** Once every question is marked: the score, and each one missed to hear again. */
function EarScore({ skill, chip, onPlay }: Drilled & { chip: React.ReactNode; onPlay: (q: EarTrainingQuestion) => Promise<void> }) {
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, padding: space.xl, justifyContent: 'center', width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
      <Reveal rise={6} style={{ alignItems: 'center', gap: space.m }}>
        {chip}
        <DrillScore results={skill.results} total={skill.total} />
        {skill.asked.map(({ question: q, right, given }, i) => (q.kind === 'ear' && !right ? (
          <MissedRow
            key={i}
            answer={answerInKey(q)}
            under={given?.length ? `You picked ${answerText(given)}` : "You didn't know"}
            play={<PlayPill label={`Play ${answerInKey(q)}`} onPlay={() => onPlay(q)} />}
          />
        ) : null))}
      </Reveal>
    </ScrollView>
  );
}

/** Under the card: I don't know, with Delete where there are several to pick, then Next. The answers themselves are the stairs. */
export function EarFooter({ skill, onFinished }: Drilled & { onFinished: () => void }) {
  const q = skill.question;
  if (q?.kind !== 'ear') return null;
  const giveUp = { label: "I don't know", onPress: () => { haptic.wrong(); skill.giveUp(); } };
  return (
    <PickFooter
      answered={skill.shown}
      next={skill.results.length + 1 >= skill.total ? 'See how you did' : 'Next'}
      onNext={() => {
        haptic.select();
        // A step or a pair still sounding would hold up the next question, which waits for quiet.
        sounding.stop();
        if (skill.mark(earRight(q, skill.given))) onFinished();
      }}
      giveUp={giveUp}
      check={q.answer.length > 1 ? (
        <View style={{ minHeight: FOOTER_BUTTON_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.m }}>
          <TextButton label="Delete" disabled={!skill.given.length} onPress={skill.takeBack} />
          <TextButton label={giveUp.label} onPress={giveUp.onPress} />
        </View>
      ) : undefined}
    >
      {null}
    </PickFooter>
  );
}
