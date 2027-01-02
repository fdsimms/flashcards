import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import { failureText } from '../../core/failure';
import type { Language } from '../../reader/api';
import { loadDrillMarks } from '../../reader/drillMarksStorage';
import { loadLessonMarks } from '../../reader/lessonMarksStorage';
import { LENGTHS, type DrillPage, type Length } from '../../reader/picture/drill';
import { gameAbout, gameTitle } from '../../reader/picture/games';
import { TUTOR, type LessonMarks } from '../../reader/picture/lesson';
import { firstPicked, makeDrill, offers, picksUses, roundsFor, typedSubject, usesLead, usesPicked, type DrillAgain, type DrillMark, type Offer, type Subject } from '../../tools/drillSubjects';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Button, Divider, ErrorNote, Group, Icon, NavRow, Section, Segments, Text, TextButton, TextInput } from '../kit';
import { hairline, MIN_TAP, radius, smooth, space, type, usePaper } from '../theme';
import { DrillPad } from './DrillPad';
import { GameRow } from './PictureStart';
import type { Api } from './SituationsTalk';

const SAMPLE = { word: 'แล้ว', means: 'already; now; and then', drawings: {} }, SAMPLE_PAGE: DrillPage = { page: 'title' };
/** How many of the rest show before all of them are asked for. */
const FIRST = 5;
const LENGTH_NAMES: Record<`${Length}`, string> = { 5: '5 minutes', 10: '10', stop: 'Until I stop' };

/** Its row in Situations' list. */
export function DrillRow({ onPress }: { onPress: () => void }) {
  return <GameRow title={gameTitle('drill', 'th')} about={gameAbout('drill', 'th')} onPress={onPress} picture={(style) => <DrillPad page={SAMPLE_PAGE} drill={SAMPLE} mood="talking" style={style} />} />;
}

/**
 * A drill's start (src/tools/drillSubjects.ts), for Situations' list (SituationsPickScene.tsx): what to drill, typed or picked, then which
 * uses of it and for how long. `again`: one to do again, which starts at its uses. `make` has Claude write the rounds.
 */
export function useDrillStart({ api, language, open, again }: { api: Api; language: Language; open: boolean; again?: DrillAgain }) {
  const [subject, setSubject] = useState<Subject | null>(again?.subject ?? null);
  const [picked, setPicked] = useState<readonly string[]>(again?.picked ?? []);
  const [length, setLength] = useState<Length>(again?.length ?? 5);
  const [typed, setTyped] = useState('');
  const [finding, setFinding] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [went, setWent] = useState<{ marks: DrillMark[]; lessons: LessonMarks }>({ marks: [], lessons: {} });
  // What was asked for last: leaving, or picking something else, drops its answer.
  const wanted = useRef<object | null>(null);
  useFocusEffect(useCallback(() => {
    let live = true;
    if (open) void Promise.all([loadDrillMarks(), loadLessonMarks()]).then(([marks, lessons]) => { if (live) setWent({ marks, lessons }); });
    return () => { live = false; };
  }, [open]));
  // Closed, it starts over the next time.
  const wasOpen = useRef(open);
  useEffect(() => {
    if (wasOpen.current && !open) { wanted.current = null; setSubject(null); setTyped(''); setFinding(null); setProblem(null); }
    wasOpen.current = open;
  }, [open]);
  useEffect(() => () => { wanted.current = null; }, []);

  const pick = (s: Subject) => { wanted.current = null; setFinding(null); setProblem(null); setSubject(s); setPicked(firstPicked(s, went.marks, went.lessons)); };
  // Its uses, from the book where it has them, or Claude.
  const find = async (text: string) => {
    const known = typedSubject(text);
    if (known) { pick(known); return; }
    const mine = {};
    wanted.current = mine;
    setFinding(text);
    setProblem(null);
    try {
      const got = await api.situationDrillUses(language, text.trim());
      if (wanted.current === mine) pick(got);
    } catch (e) {
      if (wanted.current !== mine) return;
      setFinding(null);
      setProblem(failureText(e, { what: "Couldn't look this up.", next: 'Try again.' }));
    }
  };
  const back = (): boolean => { if (!subject) return false; setSubject(null); return true; };
  const make = async () => {
    const uses = subject ? usesPicked(subject, picked) : [];
    const drill = makeDrill(subject!, picked, length, await api.situationDrill({ language, uses, ...roundsFor(uses.length, length), avoid: [] }));
    if (!drill.rounds.length) throw new Error('no rounds came back');
    return drill;
  };
  return {
    subject, back, make, ready: picked.length > 0,
    front: subject ? <PickUses subject={subject} picked={picked} onPicked={setPicked} length={length} onLength={setLength} />
      : <PickWhat {...went} typed={typed} onTyped={setTyped} finding={finding} problem={problem} onFind={(t) => void find(t)} onPick={pick} />,
  };
}

/** What the start buttons say while the rounds are written, and when they can't be (PictureStartButtons). */
export const DRILL_WRITING = { writing: 'Writing your sentences.', failed: "Couldn't write this drill." };

function PickWhat({ marks, lessons, typed, onTyped, finding, problem, onFind, onPick }: { marks: readonly DrillMark[]; lessons: LessonMarks; typed: string; onTyped: (text: string) => void; /** What's being looked up. */ finding: string | null; problem: string | null; onFind: (text: string) => void; onPick: (s: Subject) => void }) {
  const c = usePaper();
  const dark = useColorScheme() === 'dark';
  const [all, setAll] = useState(false);
  const { hard, lessons: taught, rest } = offers(marks, lessons);
  const go = () => { if (typed.trim() && !finding) { haptic.tap(); onFind(typed); } };
  const rows = (list: readonly Offer[]) => (
    <Group>{list.map((o, i) => {
      const ask = o.typed;
      return <NavRow key={o.word} first={!i} label={o.word} detail={o.about} working={!!ask && finding === ask} onPress={() => { haptic.tap(); if (o.subject) onPick(o.subject); else if (ask) onFind(ask); }} />;
    })}</Group>
  );
  return (
    <View style={{ gap: space.l, width: '100%' }}>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>What do you want to drill?</Text>
      <View style={{ gap: space.s }}>
        <TextInput
          value={typed}
          onChangeText={onTyped}
          onSubmitEditing={go}
          returnKeyType="go"
          placeholder="A word or phrase"
          accessibilityLabel="A word or phrase to drill, in Thai or English"
          placeholderTextColor={c.textTertiary}
          selectionColor={c.accent}
          keyboardAppearance={dark ? 'dark' : 'light'}
          maxLength={100}
          style={{ ...type.body, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.m, borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingVertical: space.s, minHeight: MIN_TAP }}
        />
        {typed.trim() ? <Button label={finding === typed ? 'Looking it up' : 'Drill this'} busy={finding === typed} disabled={!!finding} onPress={go} /> : null}
        {problem ? <ErrorNote message={problem} /> : null}
      </View>
      {hard.length ? <Section title="Hard to say lately">{rows(hard)}</Section> : null}
      {taught.length ? <Section title="From your lessons">{rows(taught)}</Section> : null}
      <Section title="Small words">
        {rows(all ? rest : rest.slice(0, FIRST))}
        {rest.length > FIRST ? <TextButton label={all ? 'Show fewer' : `Show all ${rest.length}`} onPress={() => { haptic.tap(); setAll(!all); }} style={{ alignSelf: 'flex-start', marginTop: space.s }} /> : null}
      </Section>
    </View>
  );
}

function PickUses({ subject, picked, onPicked, length, onLength }: { subject: Subject; picked: readonly string[]; onPicked: (keys: string[]) => void; length: Length; onLength: (l: Length) => void }) {
  const c = usePaper();
  const many = picksUses(subject);
  return (
    <View style={{ gap: space.l, width: '100%' }}>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>{subject.word}</Text>
        <Text style={{ ...type.body, color: c.textSecondary }}>{many ? usesLead(subject) : subject.means}</Text>
      </View>
      <Segments options={LENGTHS.map((l) => ({ value: `${l}` as const, label: LENGTH_NAMES[l], accessibilityLabel: l === 10 ? '10 minutes' : undefined }))} value={`${length}`} onChange={(v) => onLength(LENGTHS.find((l) => `${l}` === v) ?? 5)} />
      {many ? (
        <Group>
          {subject.uses.map((u, i) => <UseRow key={u.key} text={u.text} english={u.english} means={u.text === u.word ? u.means : undefined} picked={picked.includes(u.key)} first={!i} onPress={() => onPicked(picked.includes(u.key) ? picked.filter((k) => k !== u.key) : [...picked, u.key])} />)}
        </Group>
      ) : (
        <View style={{ gap: space.xs }}>
          <Text style={{ ...type.headline, color: c.text }}>{subject.uses[0]?.text}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{subject.uses[0]?.english}</Text>
        </View>
      )}
      {many && !picked.length ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{`Pick at least one for ${TUTOR.name} to ask about.`}</Text> : null}
    </View>
  );
}

/** One use, by its example: a tap takes it in or out. */
function UseRow({ text, english, means, picked, first, onPress }: { text: string; english: string; means?: string; picked: boolean; first: boolean; onPress: () => void }) {
  const c = usePaper();
  return (
    <HoverPressable
      onPress={() => { haptic.select(); onPress(); }}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked }}
      accessibilityLabel={`${text}. ${english}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP + space.m, paddingVertical: space.m, paddingHorizontal: space.l, opacity: pressed ? 0.6 : 1 })}
    >
      {first ? null : <Divider inset={space.l} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ ...type.headline, color: c.text }}>{text}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{english}</Text>
        {means ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{means}</Text> : null}
      </View>
      <Icon name={picked ? 'checkmark.square.fill' : 'square'} size={24} color={picked ? c.text : c.textTertiary} />
    </HoverPressable>
  );
}
