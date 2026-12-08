import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { failureText } from '../core/failure';
import type { Api, Language, ReaderText, TextStage } from '../reader/api';
import { checkScore, isRight, type CheckPicks, type CheckQuestion } from '../reader/check';
import { LANGUAGES } from '../reader/languages';
import { prefs } from '../reader/storage';
import type { UnitProgress } from '../tools/courses';
import { fillerOf, fillersIn } from '../tools/skills';
import {
  checkRecord, PART_NAMES, PART_QUESTIONS, PASS_AT, partHelp, partsToTake, partWords, recordPart, sayQuestions, textPartQuestions,
  type CheckPart, type SayQuestion,
} from '../tools/unitCheck';
import { updateUnitChecks, useUnitChecks } from '../tools/unitCheckStorage';
import { useApp } from './AppContext';
import { Button, Card, ErrorNote, Help, Loading, Screen, Tag, Text } from './kit';
import { PlayCircle } from './PlayCircle';
import { readStyle } from './reader/Reader';
import { ReaderCheck } from './reader/ReaderCheck';
import { useReadingFont } from './reader/useReadingFont';
import { loadParticle } from './speakerPref';
import { hairline, readable, space, type, useTheme } from './theme';
import { UnitCheckSay, type SayMiss } from './UnitCheckSay';
import { useCollection } from './useCrams';
import { useCourses } from './useCourses';
import { useOutputWake } from './useOutputWake';
import { useTrackedPlayer } from './useSoundingButton';

/** A question missed in a part, as the results list it. */
type Miss = { part: CheckPart; key: string } & ({ kind: 'said'; said: string; right: string; english: string } | { kind: 'picked'; asked: string; right: string });

type Outcome = { part: CheckPart; right: number; of: number };

/** How often a text still being written is asked about again. */
const POLL_MS = 3000;

/**
 * A course unit's check (src/tools/unitCheck.ts): an opening that says what it is, its parts one after another (Listen,
 * Say, Read, or the one `only` names), then the results with what was missed. Each part's result is kept as it ends.
 * Listen and Read use Read & Listen's texts and its question screen (ReaderCheck); Say is UnitCheckSay. Nothing here
 * rates, schedules or writes a card.
 */
export function UnitCheck({ language, unitId, only }: { language: Language; unitId: string; only?: CheckPart }) {
  const c = useTheme();
  const router = useRouter();
  const { repo, reader } = useApp();
  const api = reader.api;
  const course = useCourses().find((p) => p.language === language);
  const index = course?.units.findIndex((u) => u.unit.id === unitId) ?? -1;
  const unit = course && index >= 0 ? course.units[index] : undefined;
  const records = useUnitChecks();
  const record = checkRecord(records, language, unitId);
  const { notes, cards, loaded } = useCollection(repo);
  // The parts this sitting takes, fixed once it starts so a pass recorded mid-way doesn't change them.
  const [parts, setParts] = useState<CheckPart[] | null>(null);
  const [at, setAt] = useState(0);
  const [outcomes, setOutcomes] = useState<Outcome[]>([]);
  const [misses, setMisses] = useState<Miss[]>([]);
  // Counts sittings, so a part taken again asks for a fresh text.
  const [sitting, setSitting] = useState(0);
  const [say, setSay] = useState<SayQuestion[] | null>(null);

  const start = useCallback(async (which: CheckPart[]) => {
    if (!course || !unit) return;
    if (which.includes('say')) {
      const deckNotes = notes.filter((n) => unit.words.some((w) => w.started && w.noteIds.includes(n.id)));
      const unitFillers = deckNotes.flatMap((n) => fillerOf(n, language) ?? []);
      setSay(sayQuestions(language, course, index, unitFillers, fillersIn(notes, cards)(course.deck), await loadParticle()));
    }
    setParts(which.filter((p) => p === 'say' || api));
    setAt(0);
    setOutcomes([]);
    setMisses([]);
    setSitting((s) => s + 1);
  }, [course, unit, index, notes, cards, language, api]);

  const finish = (part: CheckPart, right: number, of: number, missed: Miss[]) => {
    if (of > 0) void updateUnitChecks((r) => recordPart(r, language, unitId, part, right, of, Date.now()));
    setOutcomes((o) => [...o, { part, right, of }]);
    setMisses((m) => [...m, ...missed]);
    setAt((n) => n + 1);
  };

  const title = index >= 0 ? `Unit ${index + 1} check` : 'Unit check';
  if (!course || !unit) {
    return <Screen title={title}><ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>{loaded ? <Help>This unit is no longer in your course.</Help> : <Loading />}</ScrollView></Screen>;
  }

  // ==== Opening ====
  if (!parts) {
    const which = only ? [only] : partsToTake(record);
    const needsReader = which.some((p) => p !== 'say') && !api;
    return (
      <Screen title={title} footer={<Button label="Start" disabled={!loaded || (needsReader && !which.includes('say'))} onPress={() => void start(which)} />}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
          <Text style={{ ...type.headline, color: c.text }}>{unit.unit.title}</Text>
          <Card style={{ gap: space.s }}>
            {which.map((p) => (
              <View key={p} style={{ gap: 2 }}>
                <Text style={{ ...type.body, color: c.text }}>{PART_NAMES[p]}</Text>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>{PART_ABOUT[p]}</Text>
              </View>
            ))}
          </Card>
          <Help>{`Each part is ${PART_QUESTIONS} questions, and ${PASS_AT} right passes it.`}</Help>
          {which.length > 1 ? <Help>About 5 minutes.</Help> : null}
          {needsReader ? <Help>Listening and Reading use Read & Listen. Turn it on in Settings, Read & Listen, to take them.</Help> : null}
          <Help>{"This check doesn't change any card's schedule."}</Help>
        </ScrollView>
      </Screen>
    );
  }

  // ==== Results ====
  const part = parts[at];
  if (!part) {
    return (
      <CheckResults
        title={title}
        unit={unit}
        language={language}
        outcomes={outcomes}
        misses={misses}
        onDone={() => router.back()}
        onAgain={(p) => void start([p])}
      />
    );
  }

  // ==== A part ====
  return (
    <Screen title={title} largeTitle={false}>
      {part === 'say' ? (
        say && say.length ? (
          <UnitCheckSay
            key={`say-${sitting}`}
            api={api}
            language={language}
            questions={say}
            onDone={(right, missed) => finish('say', right, say.length, missed.map((m: SayMiss, i) => ({ part: 'say' as const, key: `say:${i}`, kind: 'said' as const, ...m })))}
          />
        ) : (
          <View style={{ padding: space.l, gap: space.m }}>
            <Help>{"There aren't enough words in your deck to make this part's sentences yet."}</Help>
            <Button label="Skip this part" onPress={() => finish('say', 0, 0, [])} />
          </View>
        )
      ) : api ? (
        <TextPart key={`${part}-${sitting}`} api={api} language={language} unit={unit} part={part} onDone={(right, of, missed) => finish(part, right, of, missed)} />
      ) : null}
    </Screen>
  );
}

const PART_ABOUT: Record<CheckPart, string> = {
  listen: 'A short conversation, heard and not shown, then questions about it',
  say: 'English sentences to say in the language',
  read: 'A short text to read, then questions about it',
};

/** Asks Read & Listen for a part's text until it's written. */
function useCheckText(api: Api, language: Language, unit: UnitProgress, part: 'listen' | 'read') {
  const [text, setText] = useState<ReaderText | null>(null);
  const [stage, setStage] = useState<TextStage | undefined>();
  const [problem, setProblem] = useState<string | null>(null);
  const [asks, setAsks] = useState(0);
  const words = useMemo(() => partWords(unit, part), [unit.unit.id, part]); // eslint-disable-line react-hooks/exhaustive-deps -- the words as the part opened
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const ask = async () => {
      try {
        const got = await api.unitCheckText(language, unit.unit.scene, words, part === 'listen' ? 'dialogue' : 'story', setStage);
        if (!live) return;
        if (got) setText(got);
        else timer = setTimeout(() => void ask(), POLL_MS);
      } catch (e) {
        if (live) setProblem(failureText(e, { what: "Couldn't write this part's text.", next: 'Try again.' }));
      }
    };
    setProblem(null);
    void ask();
    return () => { live = false; if (timer) clearTimeout(timer); };
  }, [asks]); // eslint-disable-line react-hooks/exhaustive-deps -- asked again only on Try again
  return { text, stage, problem, retry: () => setAsks((n) => n + 1) };
}

const STAGE: Record<TextStage, string> = { writing: 'Writing it', translating: 'Translating it', recording: 'Recording it' };

/** Listen or Read: the text (heard for Listen, shown for Read), then its questions on Read & Listen's check screen. */
function TextPart({ api, language, unit, part, onDone }: {
  api: Api;
  language: Language;
  unit: UnitProgress;
  part: 'listen' | 'read';
  onDone: (right: number, of: number, missed: Miss[]) => void;
}) {
  const c = useTheme();
  const { text, stage, problem, retry } = useCheckText(api, language, unit, part);
  const font = useReadingFont(language);
  const [asking, setAsking] = useState(false);
  const [picks, setPicks] = useState<CheckPicks>({});
  const started = useRef(Date.now());
  const questions = useMemo(() => (text ? textPartQuestions(text) : []), [text]);

  if (problem) return <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}><ErrorNote message={problem} onRetry={retry} /></ScrollView>;
  if (!text) {
    return (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
        <Loading />
        <Help>{`${part === 'listen' ? 'The conversation' : 'The text'} is being written for this unit's words. ${stage ? `${STAGE[stage]}.` : ''}`.trim()}</Help>
      </ScrollView>
    );
  }
  const textStyle = readStyle(text, font, prefs().textSize);
  const done = () => {
    const { right } = checkScore(questions, picks);
    // Logged as read, so taking the part again gets a new text. Read, not rated: the score isn't sent, so it doesn't steer how hard texts are.
    void api.logReading(text.id, { finished: true, words_glossed: [], words_flagged: [], audio_speed: null, listen_only: part === 'listen', seconds: Math.round((Date.now() - started.current) / 1000) }).catch(() => undefined);
    onDone(right, questions.length, questions.filter((q) => !isRight(q, picks)).map((q) => missOf(part, q)));
  };

  if (asking) {
    return (
      <ReaderCheck
        api={api}
        text={text}
        questions={questions}
        picks={picks}
        textStyle={textStyle}
        onPick={(key, pick) => setPicks((prev) => ({ ...prev, [key]: pick }))}
        onPlayWord={() => undefined}
        onDone={done}
      />
    );
  }
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.l }}>
      {part === 'listen' ? (
        <ListenToText api={api} text={text} />
      ) : (
        <View style={{ gap: space.m }}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>Read it</Text>
          {text.lines.map((line, i) => (
            <Text key={i} selectable style={{ fontSize: textStyle.fontSize, lineHeight: textStyle.lineHeight, fontFamily: textStyle.font.fontFamily, color: c.text }}>
              {line.words.map((w) => w.text).join('')}
            </Text>
          ))}
        </View>
      )}
      <Button label="Answer the questions" disabled={!questions.length} onPress={() => setAsking(true)} />
      {!questions.length ? <Help>{"This text has nothing to ask about. Try again for another."}</Help> : null}
    </ScrollView>
  );
}

const missOf = (part: CheckPart, q: CheckQuestion): Miss => {
  if (q.kind === 'text') return { part, key: q.key, kind: 'picked', asked: q.english, right: q.choices[q.answer].english };
  if (q.kind === 'listen') return { part, key: q.key, kind: 'picked', asked: 'Which line did you hear?', right: q.choices[q.answer] };
  return { part, key: q.key, kind: 'picked', asked: `What does ${q.word} mean here?`, right: q.choices[q.answer] };
};

/** The Listen part's conversation, played line after line and never shown. */
function ListenToText({ api, text }: { api: Api; text: ReaderText }) {
  const c = useTheme();
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  const status = useAudioPlayerStatus(player);
  const wake = useOutputWake();
  const lines = useMemo(() => text.lines.flatMap((l, i) => (l.audio ? [i] : [])), [text]);
  // Where Play has got to in `lines`, or null when it isn't playing.
  const [at, setAt] = useState<number | null>(null);
  const [heard, setHeard] = useState(false);
  const playFrom = async (k: number) => {
    if (k >= lines.length) { setAt(null); setHeard(true); return; }
    setAt(k);
    if (k === 0) await wake();
    player.replace(api.audioSource(text.id, lines[k]));
    player.play();
  };
  useEffect(() => {
    if (at !== null && status.didJustFinish) void playFrom(at + 1);
  }, [status.didJustFinish]); // eslint-disable-line react-hooks/exhaustive-deps
  const playing = at !== null;
  return (
    <View style={{ alignItems: 'center', gap: space.m, paddingTop: space.l }}>
      <Text style={{ ...type.headline, color: c.text, textAlign: 'center' }}>Listen to the conversation</Text>
      <PlayCircle
        playing={playing}
        onPress={() => { if (playing) { player.pause(); setAt(null); } else void playFrom(0); }}
        accessibilityLabel={playing ? 'Stop' : heard ? 'Play it again' : 'Play the conversation'}
      />
      <Help>{playing ? `Line ${at! + 1} of ${lines.length}` : heard ? 'Play it again as often as you like, then answer the questions.' : "It isn't shown. Play it as often as you like."}</Help>
    </View>
  );
}

/** The results (the approved Check mock): each part's score, what was missed, and what comes next. */
function CheckResults({ title, unit, language, outcomes, misses, onDone, onAgain }: {
  title: string;
  unit: UnitProgress;
  language: Language;
  outcomes: Outcome[];
  misses: Miss[];
  onDone: () => void;
  onAgain: (part: CheckPart) => void;
}) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  const taken = outcomes.filter((o) => o.of > 0);
  const notYet = taken.filter((o) => o.right < PASS_AT).map((o) => o.part);
  return (
    <Screen
      title={title}
      footer={(
        <View style={{ gap: space.s }}>
          <Button label="Done" onPress={onDone} />
          {notYet.length ? <Button variant="secondary" label={`Try ${PART_NAMES[notYet[0]].toLowerCase()} again now`} onPress={() => onAgain(notYet[0])} /> : null}
        </View>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
        <Text style={{ ...type.headline, color: c.text }}>{unit.unit.title}</Text>
        <Card style={{ gap: 0, paddingVertical: space.xs }}>
          {taken.map((o, i) => {
            const passed = o.right >= PASS_AT;
            return (
              <View key={o.part} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ ...type.body, color: c.text }}>{PART_NAMES[o.part]}</Text>
                  <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${o.right} of ${o.of} right`}</Text>
                </View>
                <Tag text={passed ? 'Passed' : 'Not yet'} color={passed ? c.goodInk : c.warningInk} fill={passed ? c.goodFill : c.warningFill} />
              </View>
            );
          })}
        </Card>
        {misses.length ? (
          <View style={{ gap: space.s }}>
            <Text style={{ ...type.overline, color: c.textSecondary }}>What you missed</Text>
            {misses.map((m) => (
              <Card key={m.key} style={{ gap: space.xs }}>
                {m.kind === 'said' ? (
                  <>
                    <Text style={{ ...type.caption, color: c.textSecondary }}>You said</Text>
                    <Text selectable accessibilityLanguage={speech} style={{ ...type.body, color: c.text }}>{m.said || 'Nothing'}</Text>
                    <Text style={{ ...type.caption, color: c.textSecondary }}>Right</Text>
                    <Text selectable accessibilityLanguage={speech} style={{ ...type.body, fontWeight: '600', color: c.text }}>{m.right}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>{m.english}</Text>
                  </>
                ) : (
                  <>
                    <Text style={{ ...type.caption, color: c.textSecondary }}>{PART_NAMES[m.part]}</Text>
                    <Text style={{ ...type.body, color: c.text }}>{m.asked}</Text>
                    <Text style={{ ...type.caption, color: c.textSecondary }}>Right</Text>
                    <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{m.right}</Text>
                  </>
                )}
              </Card>
            ))}
          </View>
        ) : null}
        {notYet.map((p) => (
          <View key={p} style={{ gap: space.xs }}>
            <Text style={{ ...type.subhead, color: c.text }}>{`${PART_NAMES[p]} comes back in tomorrow's plan.`}</Text>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{partHelp(p, unit)}</Text>
          </View>
        ))}
        <Help>{"This check doesn't change any card's schedule."}</Help>
      </ScrollView>
    </Screen>
  );
}
