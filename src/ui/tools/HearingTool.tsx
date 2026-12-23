import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View } from 'react-native';
import { hasThai, japaneseFont, thaiTextStyle } from '../../core/script';
import { readerLanguageOf } from '../../core/leechHint';
import { drawHearing, HEARING, hearingPatterns, targetsFor, questionKey, ROUND_LENGTH, roundResults, soundById, soundOf, toneOf, validFocus, weakestSound, TONE_SET, type HearingAnswer, type HearingFocus, type HearingLanguage, type HearingQuestion, type HearingSet, type HearingWord, type SoundResult } from '../../tools/hearing';
import { toneSets } from '../../tools/norwegian/hearing';
import { TONE_NAMES, type Tone } from '../../tools/thai/script';
import { loadNorwegianTones } from '../norwegianTonesFile';
import { useLanguageFont } from '../AppFont';
import { haptic } from '../haptics';
import { AnswerChoice } from '../AnswerChoice';
import { type AnswerState, Button, Card, EmptyState, Help, Meter, Text } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { hairline, space, type, useTheme } from '../theme';
import type { ToolScreenProps } from './index';
import { ListenPrompt, PracticeCard } from './PracticeCard';
import { ToneContour, ToneContours } from './ToneContour';
import { PlayButton, Status, ToolLanguage, ToolScreen, useToolLanguage, useToolPref } from './ToolScreen';
import { LANGUAGES } from '../../reader/languages';
import { useHearingAudio, type HeardIn } from './useHearingAudio';
import { useMarks } from './useMarks';
import { useRetries } from './useRetries';
import { RoundProgress } from '../RoundProgress';
import { RoundScore } from '../RoundScore';

/** An answer: the word picked (its index in the set), the tone picked (Thai's name, Norwegian's 1 or 2), or null for I don't know. */
type Picked = { choice: number | string | null };

/** What the line under the play button says about the voice. */
function voiceLine(heard: HeardIn | null): string | undefined {
  if (!heard) return undefined;
  if (heard.kind === 'voice') return heard.of > 1 ? `Voice ${heard.index + 1} of ${heard.of}. Play it again for another voice.` : undefined;
  if (heard.kind === 'none') return "Couldn't play this word. It needs its recording, and Read & Listen is off or couldn't be reached. Skip it to go on.";
  if (heard.why === 'off') return "Only the phone's voice. Turn on Read & Listen to hear each word in 3 or 4 voices.";
  if (heard.why === 'unreachable') return "Only the phone's voice: Read & Listen couldn't be reached. Words recorded before still play in their voices.";
  return "Only the phone's voice: Read & Listen has no voices for this language.";
}

/**
 * Hearing sounds (src/tools/hearing.ts), as Review's card (PracticeCard.tsx): a word is played and
 * the footer lists the words it could have been, or for a Thai tone question the five tones. Each
 * play of a question is the next of the language's voices (useHearingAudio). Which sounds are
 * practiced is in the header's menu. After `ROUND_LENGTH` answers the round's results show by
 * sound, with the weakest offered on its own. A miss comes back a few questions later, and each
 * answer is tallied against its sound (useMarks), so the sounds missed lately come up more. Nothing
 * here grades a card.
 */
export function HearingTool({ tool, repo, readerApi, params }: ToolScreenProps) {
  const router = useRouter();
  const c = useTheme();
  // Opened on a language and group (Review's session end on Thai tones, a course unit's tools): those, until another is chosen here.
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  const opened = useMemo(() => tool.languages.find((l) => l === params.language), [tool.languages, params.language]);
  // Norwegian's tones are asked from the deck's native speaker recordings (src/tools/norwegian/hearing.ts).
  const [own, setOwn] = useState<{ language: string; sets: HearingSet[] } | null>(null);
  useEffect(() => {
    if (language !== 'nb' || own?.language === language) return;
    let live = true;
    Promise.all([repo.listNotes(), loadNorwegianTones()]).then(([notes, tones]) => {
      if (live) setOwn({ language, sets: tones ? toneSets(notes.filter((n) => readerLanguageOf(n) === 'nb'), tones) : [] });
    }, () => { if (live) setOwn({ language, sets: [] }); });
    return () => { live = false; };
  }, [language, repo]); // eslint-disable-line react-hooks/exhaustive-deps
  const loaded = language !== 'nb' || own?.language === language;
  const def = useMemo(() => {
    const base = HEARING[language] as HearingLanguage;
    const sets = own?.language === language ? own.sets : [];
    return sets.length ? { ...base, sets: [...base.sets, ...sets] } : base;
  }, [language, own]);
  const [groups, setGroups] = useToolPref('hearingGroups');
  // A focus not saved as the language's choice: the group Review opened on, or one sound from a
  // round's results. Cleared by choosing sounds in the menu or another language.
  const [override, setOverride] = useState<{ language: string; focus: HearingFocus } | null>(
    () => (opened && params.group ? { language: opened, focus: { kind: 'group', id: params.group } } : null),
  );
  const focus: HearingFocus = validFocus(def, override?.language === language
    ? override.focus
    : groups[language] ? { kind: 'group', id: groups[language]! } : { kind: 'all' });
  const scope = `${language}|${focus.kind}:${focus.kind === 'all' ? '' : focus.id}`;

  const audio = useHearingAudio(repo, readerApi, language);
  // Only the phone's voice: a set it can't say (Russian stress) isn't asked.
  const recorded = audio.voiceCount > 0;
  const marks = useMarks(tool.id, language);
  const retries = useRetries<HearingQuestion>();
  const [question, setQuestion] = useState<HearingQuestion | undefined>();
  const [picked, setPicked] = useState<Picked | null>(null);
  const [answers, setAnswers] = useState<HearingAnswer[]>([]);
  const [results, setResults] = useState<SoundResult[] | null>(null);
  const [heard, setHeard] = useState<HeardIn | null>(null);
  // Which voice the next play is in: each play moves on one, from a random start for each question.
  const turn = useRef(0);

  const set = question ? def.sets[question.set] : undefined;
  const target = set && question ? set.words[question.target] : undefined;

  const play = (word: HearingWord, next = true) => {
    const t = turn.current;
    if (next) turn.current++;
    void audio.play(word, t).then((h) => setHeard(h));
  };

  const ask = (current: HearingQuestion | undefined) => {
    const previous = current ? questionKey(current) : undefined;
    if (!targetsFor(def, focus, recorded).length) { setQuestion(undefined); return; }
    const draw = () => marks.pick(() => drawHearing(def, focus, previous, Math.random, recorded) as HearingQuestion, (q) => hearingPatterns(def, q), questionKey);
    const q = retries.next(scope, previous, draw);
    setQuestion(q);
    setPicked(null);
    turn.current = Math.floor(Math.random() * 4);
    const word = q ? def.sets[q.set]?.words[q.target] : undefined;
    if (word) play(word);
  };
  // A new round whenever the language or what's practiced changes, once the voices are known.
  useEffect(() => {
    if (!audio.ready || !loaded) return;
    setAnswers([]);
    setResults(null);
    ask(undefined);
  }, [scope, audio.ready, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const rightTone = target && set?.sound === TONE_SET ? toneOf(target) : undefined;
  // A tone as said after an answer: Thai's by its name, else the language's own (Tone 2).
  const toneLabel = (t: string) => def.tones?.find((s) => s.id === `tone:${t}`)?.label ?? `${TONE_NAMES[t as Tone]} tone`;
  const choose = (choice: number | string | null) => {
    if (!question || !set || !target || picked) return;
    const right = question.kind === 'tone' ? choice === rightTone : choice === question.target;
    setPicked({ choice });
    marks.mark(hearingPatterns(def, question), right);
    setAnswers((a) => [...a, { sound: soundOf(set, target), right }]);
    if (right) haptic.right();
    else {
      haptic.wrong();
      retries.missed(scope, questionKey(question), question);
    }
  };
  const roundDone = answers.length >= ROUND_LENGTH;
  const next = () => {
    if (roundDone) { setResults(roundResults(def, answers)); return; }
    ask(question);
  };
  const newRound = (f: HearingFocus) => {
    setAnswers([]);
    setResults(null);
    if (f.kind === 'sound') setOverride({ language, focus: f });
    else {
      setOverride(null);
      const nextGroups = { ...groups };
      if (f.kind === 'group') nextGroups[language] = f.id;
      else delete nextGroups[language];
      setGroups(nextGroups);
    }
    // The same focus asks no new question by itself (the effect only follows a change): ask here.
    const same = f.kind === focus.kind && (f.kind === 'all' || (focus.kind !== 'all' && f.id === focus.id));
    if (same) ask(question);
  };

  const motion = useRef<CardMotion | null>(null);
  const answered = !!picked;
  const right = !!picked && (question?.kind === 'tone' ? picked.choice === rightTone : picked.choice === question?.target);
  const sound = set && target ? soundById(def, soundOf(set, target)) : undefined;
  const line = heard?.kind === 'none' && target?.file ? "Couldn't play this word's recording. Skip it to go on." : voiceLine(heard);

  const menu = [
    <Stack.Toolbar.Menu key="sounds" inline title="Sounds">
      <Stack.Toolbar.MenuAction isOn={focus.kind === 'all'} onPress={() => newRound({ kind: 'all' })}>All sounds</Stack.Toolbar.MenuAction>
      {def.groups.map((g) => (
        <Stack.Toolbar.MenuAction key={g.id} isOn={focus.kind === 'group' && focus.id === g.id} onPress={() => newRound({ kind: 'group', id: g.id })}>{g.label}</Stack.Toolbar.MenuAction>
      ))}
      {focus.kind === 'sound' ? <Stack.Toolbar.MenuAction isOn onPress={() => {}}>{soundById(def, focus.id)?.label ?? ''}</Stack.Toolbar.MenuAction> : null}
    </Stack.Toolbar.Menu>,
  ];

  let body: React.ReactNode;
  let footer: React.ReactNode;
  if (results) {
    const firstTry = answers.filter((a) => a.right).length;
    const weakest = weakestSound(results);
    body = <RoundResults results={results} right={firstTry} asked={answers.length} weakest={weakest} />;
    footer = (
      <View style={{ gap: space.s }}>
        <Button label="Another round" onPress={() => newRound(focus)} />
        {weakest ? <Button variant="secondary" label={`Practice ${weakest.label.replace(/^./, (ch) => ch.toLowerCase())}`} onPress={() => newRound({ kind: 'sound', id: weakest.sound })} /> : null}
      </View>
    );
  } else if (question && set && target) {
    const isTone = question.kind === 'tone';
    const front = (
      <View style={{ gap: space.xl, width: '100%' }}>
        <RoundProgress results={Array.from({ length: ROUND_LENGTH }, (_, i) => answers[i]?.right)} total={ROUND_LENGTH} at={answered ? answers.length - 1 : answers.length} />
        <ListenPrompt wave label="Play the word again" hint={isTone ? 'Which tone did you hear?' : 'Which did you hear?'} onPlay={() => play(target)}>
          {line ? <Help>{line}</Help> : null}
        </ListenPrompt>
      </View>
    );
    const back = answered ? (
      <View style={{ gap: space.m }}>
        <View style={{ alignItems: 'center' }}>
          {right
            ? <Status tone="good">{isTone && rightTone ? `Right. ${toneLabel(rightTone)}.` : 'Right.'}</Status>
            : <Status tone="bad">{isTone && rightTone ? `Incorrect. It's ${def.tones ? toneLabel(rightTone).toLowerCase() : TONE_NAMES[rightTone as Tone].toLowerCase()}.` : `Incorrect. It was ${target.word}.`}</Status>}
        </View>
        {isTone && rightTone ? (
          <View style={{ alignItems: 'center', gap: space.s }}>
            {def.tones ? null : <ToneContour tone={rightTone as Tone} width={64} />}
            <WordLines word={target} centered />
            <PlayButton label={`Play ${target.word}`} onPress={() => play(target)} />
          </View>
        ) : null}
        {!right && sound ? (
          <View style={{ gap: space.xs, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>
            <Text style={{ ...type.overline, color: c.textSecondary }}>{sound.label}</Text>
            <Text style={{ ...type.subhead, color: c.text }}>{sound.tip}</Text>
            {!isTone ? <Text style={{ ...type.subhead, color: c.textSecondary }}>Play each word below to compare them.</Text> : null}
          </View>
        ) : null}
      </View>
    ) : undefined;
    body = (
      <PracticeCard
        questionKey={`${questionKey(question)}|${scope}|${answers.length}`}
        cardKey={`${questionKey(question)}|${scope}|${answers.length}|${String(picked?.choice)}`}
        swipe={false}
        motion={motion}
        onMark={() => {}}
        front={front}
        back={back}
      />
    );
    footer = (
      <View style={{ gap: space.s }}>
        {isTone && rightTone && def.tones
          ? def.tones.map((t) => {
            const id = t.id.slice('tone:'.length);
            return <ToneChoice key={t.id} label={t.label} hint={t.tip} state={!picked ? 'open' : id === rightTone ? 'right' : id === picked.choice ? 'wrong' : 'other'} onPress={() => choose(id)} />;
          })
          : isTone && rightTone
          ? <ToneContours tone={rightTone as Tone} picked={picked ? { tone: picked.choice as Tone | null } : null} onChoose={(t) => choose(t)} />
          : set.words.map((w, i) => (
            <Choice
              key={`${w.word}|${i}`}
              word={w}
              state={!picked ? 'open' : i === question.target ? 'right' : i === picked.choice ? 'wrong' : 'other'}
              onPress={() => choose(i)}
              onPlay={picked ? () => play(w, false) : undefined}
            />
          ))}
        {answered
          ? <Button label={roundDone ? 'See how you did' : 'Next'} onPress={next} />
          // A word that couldn't be played is skipped, not counted as missed: there was nothing to hear.
          : heard?.kind === 'none'
            ? <Button variant="secondary" label="Skip" onPress={() => { haptic.tap(); ask(question); }} />
            : <Button variant="secondary" label="I don't know" onPress={() => choose(null)} />}
      </View>
    );
  } else if (audio.ready && loaded && language === 'nb' && focus.kind === 'group' && focus.id === 'tones') {
    body = (
      <View style={{ padding: space.l }}>
        <EmptyState icon="waveform" title="No tone recordings yet" body="Tone questions play native speaker recordings from your Norwegian cards. Get them in Deck options, Native recordings. Or choose other sounds in the menu." />
      </View>
    );
    footer = <View />;
  } else if (audio.ready && loaded) {
    // Nothing to ask: the sounds chosen are ones only Azure's recordings can say.
    body = (
      <View style={{ padding: space.l }}>
                <EmptyState icon="waveform" title="These sounds need recordings" body={readerApi ? "The phone's voice can't say them apart. Choose other sounds in the menu." : "The phone's voice can't say them apart. Turn on Read & Listen for Azure's recordings, or choose other sounds in the menu."}>
          {readerApi ? null : <Button label="Turn on Read & Listen" onPress={() => router.push('/read-settings')} />}
        </EmptyState>
      </View>
    );
    footer = <View />;
  } else {
    body = <View />;
    footer = <View />;
  }

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={(l) => { setLanguage(l); setOverride(null); }}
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

/** A word's romanization and meaning, under it. */
function WordLines({ word, centered }: { word: HearingWord; centered?: boolean }) {
  const c = useTheme();
  const language = React.useContext(ToolLanguage);
  const font = useLanguageFont(language);
  const align = centered ? 'center' as const : 'left' as const;
  const wordStyle = { ...(hasThai(word.word) ? { ...thaiTextStyle('large'), fontSize: 26 } : { ...type.title, fontWeight: '400' as const }), ...japaneseFont(word.word, 'ja', font) };
  return (
    <View style={{ gap: 2 }}>
      <Text accessibilityLanguage={language ? LANGUAGES[language].speech : undefined} style={{ ...wordStyle, color: c.text, textAlign: align }}>{word.word}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: align }}>{word.roman}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: align }}>{word.meaning}</Text>
    </View>
  );
}

/** One word to choose: its romanization and meaning are shown before answering too, since telling the sounds apart is the question, not reading. */
function Choice({ word, state, onPress, onPlay }: {
  word: HearingWord;
  state: AnswerState;
  onPress: () => void;
  onPlay?: () => void;
}) {
  return (
    <AnswerChoice
      state={state}
      onPress={onPress}
      accessibilityLabel={`${word.word}, ${word.roman}, ${word.meaning}`}
      trail={onPlay ? <PlayButton label={`Play ${word.word}`} onPress={onPlay} /> : undefined}
    >
      <WordLines word={word} />
    </AnswerChoice>
  );
}

/** A tone to choose where the language's tones aren't Thai's (Norwegian's two): its name and what it sounds like. */
function ToneChoice({ label, hint, state, onPress }: { label: string; hint: string; state: AnswerState; onPress: () => void }) {
  const c = useTheme();
  return (
    <AnswerChoice state={state} onPress={onPress} label={label} accessibilityLabel={`${label}. ${hint}`}>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text>
    </AnswerChoice>
  );
}

/** A round's end: how many were heard right, and each sound's share, the weakest first. */
function RoundResults({ results, right, asked, weakest }: { results: SoundResult[]; right: number; asked: number; weakest: SoundResult | undefined }) {
  const c = useTheme();
  return (
    <View style={{ padding: space.l, gap: space.m }}>
      <Card>
        <RoundScore right={right} asked={asked} what="heard right" />
      </Card>
      <Card>
        <Text style={{ ...type.overline, color: c.textSecondary }}>By sound</Text>
        <View style={{ gap: space.m }}>
          {results.map((r) => (
            <View key={r.sound} style={{ gap: space.xs }} accessible accessibilityLabel={`${r.label}: ${r.right} of ${r.asked} right`}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
                <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{r.label}</Text>
                <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${r.right} / ${r.asked}`}</Text>
              </View>
              <Meter value={r.right / r.asked} color={r === weakest ? c.danger : c.countDue} />
            </View>
          ))}
        </View>
        {weakest ? <Help>{`${weakest.label} will come up more often until you get it right more.`}</Help> : null}
      </Card>
    </View>
  );
}
