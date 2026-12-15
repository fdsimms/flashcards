import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import Svg, { Line, Path } from 'react-native-svg';
import { Stack } from 'expo-router';
import {
  BANDS, bandById, boostCurve, drawEar, earPatterns, questionKey, ROUND_LENGTH, roundResults, weakestBand,
  type BandId, type BandResult, type EarAnswer, type EarQuestion,
} from '../../tools/ear/eq';
import { haptic } from '../haptics';
import { answerLook, type AnswerState, Button, Card, Help, Icon, Meter, Tappable, Text } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { MIN_TAP, hairline, space, type, useTheme } from '../theme';
import type { ToolScreenProps } from './index';
import { ListenPrompt, PracticeCard } from './PracticeCard';
import { Status, ToolScreen } from './ToolScreen';
import { useEarAudio } from './useEarAudio';
import { useMarks } from './useMarks';
import { useRetries } from './useRetries';
import { useToolLanguage } from './ToolScreen';
import { RoundScore } from '../RoundScore';

/** The marks, retries and plan count are kept under one language: the sounds aren't a language's. */
const MARK_LANGUAGE = 'en';

/**
 * Production ear (src/tools/ear): the same noise is played flat, then with one band turned up,
 * and the footer asks whether the boost was low, mid or high. Each question is made up on the spot
 * and played from memory (useEarAudio), so nothing is stored but what the phone just played. After
 * an answer the card says what the band is like, draws the boost and plays the tone at its center.
 * After `ROUND_LENGTH` answers the round's results show by band, with the weakest offered on its
 * own. A miss comes back a few questions later, and each answer is tallied against its band
 * (useMarks), so the bands missed lately come up more. Nothing here grades a card.
 */
export function EarTool({ tool, params }: ToolScreenProps) {
  const c = useTheme();
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  const audio = useEarAudio();
  const marks = useMarks(tool.id, MARK_LANGUAGE);
  const retries = useRetries<EarQuestion>();
  // A band picked from a round's results, practiced on its own until the next round.
  const [only, setOnly] = useState<BandId | null>(null);
  const scope = `ear|${only ?? 'all'}`;
  const [question, setQuestion] = useState<EarQuestion | undefined>();
  const [picked, setPicked] = useState<BandId | 'none' | null>(null);
  const [answers, setAnswers] = useState<EarAnswer[]>([]);
  const [results, setResults] = useState<BandResult[] | null>(null);
  const motion = useRef<CardMotion | null>(null);

  const ask = (current: EarQuestion | undefined) => {
    const previous = current?.band;
    const draw = () => marks.pick(() => {
      // Only one band: every question is that band's, with new noise.
      const q = drawEar(only ? undefined : previous);
      return only ? { ...q, band: only } : q;
    }, earPatterns, questionKey);
    const q = retries.next(scope, previous, draw);
    setQuestion(q);
    setPicked(null);
    void audio.play(q);
  };
  // A first question, and a new one when a band is picked to practice on its own.
  useEffect(() => {
    setAnswers([]);
    setResults(null);
    ask(undefined);
  }, [scope]); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (choice: BandId | null) => {
    if (!question || picked) return;
    const right = choice === question.band;
    setPicked(choice ?? 'none');
    marks.mark(earPatterns(question), right);
    setAnswers((a) => [...a, { band: question.band, right }]);
    if (right) haptic.success();
    else {
      haptic.answer();
      retries.missed(scope, questionKey(question), question);
    }
  };
  const roundDone = answers.length >= ROUND_LENGTH;
  const next = () => {
    if (roundDone) { setResults(roundResults(answers)); return; }
    ask(question);
  };
  const newRound = (band: BandId | null) => {
    setAnswers([]);
    setResults(null);
    if (band !== only) setOnly(band);
    else ask(question);
  };

  const answered = picked !== null;
  const right = answered && picked === question?.band;
  const band = question ? bandById(question.band) : undefined;
  const menu = [
    <Stack.Toolbar.Menu key="bands" inline title="Bands">
      <Stack.Toolbar.MenuAction isOn={only === null} onPress={() => newRound(null)}>All bands</Stack.Toolbar.MenuAction>
      {BANDS.map((b) => (
        <Stack.Toolbar.MenuAction key={b.id} isOn={only === b.id} onPress={() => newRound(b.id)}>{`${b.label} boosts`}</Stack.Toolbar.MenuAction>
      ))}
    </Stack.Toolbar.Menu>,
  ];

  let body: React.ReactNode = <View />;
  let footer: React.ReactNode = <View />;
  if (results) {
    const firstTry = answers.filter((a) => a.right).length;
    const weakest = weakestBand(results);
    body = <RoundResults results={results} right={firstTry} asked={answers.length} weakest={weakest} />;
    footer = (
      <View style={{ gap: space.s }}>
        <Button label="Another round" onPress={() => newRound(only)} />
        {weakest && only !== weakest.band ? <Button variant="secondary" label={`Practice ${weakest.label.toLowerCase()} boosts`} onPress={() => newRound(weakest.band)} /> : null}
      </View>
    );
  } else if (question && band) {
    const front = (
      <ListenPrompt label="Play the sound again" hint="Same noise twice: flat, then with one band turned up. Headphones work best." onPlay={() => void audio.play(question)}>
        <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>Is the boost low, mid or high?</Text>
      </ListenPrompt>
    );
    const back = answered ? (
      <View style={{ gap: space.m }}>
        <View style={{ alignItems: 'center' }}>
          {right ? <Status tone="good">Right.</Status> : <Status tone="bad">{`Incorrect. It was ${band.label.toLowerCase()}.`}</Status>}
        </View>
        <Text style={{ ...type.headline, color: c.text }}>{`${band.label}: ${band.name}, up 15 dB.`}</Text>
        <Text style={{ ...type.body, color: c.textBody }}>{`${band.like} ${band.sounds}`}</Text>
        <BoostCurve band={band.id} />
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button variant="secondary" label="Flat, then boosted" style={{ flex: 1 }} onPress={() => void audio.play(question)} />
          <Button variant="secondary" label={`Tone at ${band.hz >= 1000 ? `${band.hz / 1000} kHz` : `${band.hz} Hz`}`} style={{ flex: 1 }} onPress={() => void audio.playAnchor(question)} />
        </View>
        {!right ? <Help>{`${band.label} boosts will come up more often until you get them right more.`}</Help> : null}
      </View>
    ) : undefined;
    body = (
      <PracticeCard
        questionKey={`${questionKey(question)}|${question.seed}|${scope}|${answers.length}`}
        cardKey={`${question.seed}|${scope}|${answers.length}|${String(picked)}`}
        swipe={false}
        motion={motion}
        onMark={() => {}}
        front={front}
        back={back}
      />
    );
    footer = (
      <View style={{ gap: space.s }}>
        {BANDS.map((b) => (
          <BandChoice key={b.id} label={b.label} state={!picked ? 'open' : b.id === question.band ? 'right' : b.id === picked ? 'wrong' : 'other'} onPress={() => choose(b.id)} />
        ))}
        {answered
          ? <Button label={roundDone ? 'See how you did' : 'Next'} onPress={next} />
          : <Button variant="secondary" label="I don't know" onPress={() => choose(null)} />}
        <Text style={{ ...type.caption, color: c.textSecondary, textAlign: 'center' }}>{`${Math.min(answers.length + (answered ? 0 : 1), ROUND_LENGTH)} of ${ROUND_LENGTH}`}</Text>
      </View>
    );
  }

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={setLanguage}
      shown={answered}
      onRandomize={() => { if (!results) next(); }}
      onShow={() => choose(null)}
      onMark={() => next()}
      fill
      footer={footer}
      menu={menu}
    >
      {body}
    </ToolScreen>
  );
}

/** One band to choose. */
function BandChoice({ label, state, onPress }: { label: string; state: AnswerState; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      disabled={state !== 'open'}
      accessibilityRole="button"
      accessibilityLabel={`${label}${state === 'right' ? ', right' : state === 'wrong' ? ', your pick, wrong' : ''}`}
      accessibilityState={{ disabled: state !== 'open' }}
      scaleTo={0.98}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP + 6, paddingHorizontal: space.l, paddingVertical: space.s, ...answerLook(c, state) }}
    >
      {state === 'right' ? <Icon name="checkmark.circle.fill" size={20} color={c.countDue} /> : null}
      {state === 'wrong' ? <Icon name="xmark.circle.fill" size={20} color={c.danger} /> : null}
      <Text style={{ ...type.headline, color: c.text, flex: 1 }}>{label}</Text>
    </Tappable>
  );
}

/** Where the boost sits, from 20 Hz to 20 kHz. */
function BoostCurve({ band }: { band: BandId }) {
  const c = useTheme();
  const width = 300;
  const height = 70;
  const base = 52;
  const points = boostCurve(band);
  const top = Math.max(...points.map((p) => p.db));
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${(p.at * width).toFixed(1)} ${(base - (p.db / top) * (base - 6)).toFixed(1)}`).join(' ');
  return (
    <View accessible accessibilityLabel={`A wide boost centered near ${bandById(band).name.replace('about ', '')}`} style={{ gap: space.xs }}>
      <Svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
        <Line x1={0} y1={base} x2={width} y2={base} stroke={c.border} strokeWidth={1} />
        <Path d={`${d} L${width} ${base} L0 ${base} Z`} fill={c.accentFill} />
        <Path d={d} fill="none" stroke={c.accent} strokeWidth={2} />
      </Svg>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {['20 Hz', '200 Hz', '2 kHz', '20 kHz'].map((t) => <Text key={t} style={{ ...type.caption, color: c.textSecondary }}>{t}</Text>)}
      </View>
    </View>
  );
}

/** A round's end: how many were heard right, and each band's share, the weakest first. */
function RoundResults({ results, right, asked, weakest }: { results: BandResult[]; right: number; asked: number; weakest: BandResult | undefined }) {
  const c = useTheme();
  return (
    <View style={{ padding: space.l, gap: space.m }}>
      <Card>
        <RoundScore heading="Round done" right={right} asked={asked} what="heard right" />
      </Card>
      <Card>
        <Text style={{ ...type.overline, color: c.textSecondary }}>By band</Text>
        <View style={{ gap: space.m }}>
          {results.map((r) => (
            <View key={r.band} style={{ gap: space.xs }} accessible accessibilityLabel={`${r.label}: ${r.right} of ${r.asked} right`}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
                <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{r.label}</Text>
                <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${r.right} / ${r.asked}`}</Text>
              </View>
              <Meter value={r.right / r.asked} color={r === weakest ? c.danger : c.countDue} />
            </View>
          ))}
        </View>
        {weakest ? <Help>{`${weakest.label} boosts will come up more often until you get them right more.`}</Help> : null}
      </Card>
    </View>
  );
}
