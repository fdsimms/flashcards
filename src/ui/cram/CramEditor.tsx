import { DatePicker, Host } from '@expo/ui/swift-ui';
import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert, ScrollView, useColorScheme, View } from 'react-native';
import {
  CRAM_LANGUAGE_CHOICES, carriedText, carryOver, cramDay, hasLeftovers, learnedText, cramId, cramTag, cramNotes, cramProblem, dayChoices, lastCramLanguage, MISSED_MAX, standInName, withThemes, type Cram,
} from '../../core/cram';
import { addMissedLines, type MissedLine } from '../../core/cramMissed';
import { lineWordIndex, notesForWords } from '../../core/cramLines';
import { dayKeyOf, studyDayStart } from '../../core/day';
import { failureText } from '../../core/failure';
import type { AppRepo } from '../AppContext';
import { haptic } from '../haptics';
import { Button, Card, CheckboxRow, ErrorNote, Field, Group, Help, Screen, Select, SwitchRow, Text } from '../kit';
import { RegisterPicker } from '../reader/RegisterPicker';
import type { RegisterLevel } from '../../reader/registerLevel';
import { LANGUAGES } from '../../reader/languages';
import { readable, space, type, useTheme } from '../theme';
import { capCramCards, deleteCram, saveCram, startCram, useCollection, useCramClock, useCrams } from '../useCrams';
import { Pill } from './CramBits';
import { useMissedLately } from './useMissedLately';
import { leaveScreen } from '../leaveScreen';
import { PRACTICE_PATH } from '../tabPaths';
import { useKeyboardScroll } from '../useKeyboardScroll';

const ANY_LANGUAGE = 'Any language';
const NO_LINES: MissedLine[] = [];

/**
 * A cram's sheet. A new one asks what it's for, the day (a chip for each of the next five days, or
 * Other for the calendar), the language (the last cram's, to start), and which words it starts with
 * (the lines got wrong in Situations, when it's opened from there; the ones not used last time; the ones missed lately, unchecked to start, since they're seldom
 * about the topic). Next saves it, opens its page and starts planning over it: what you want to talk
 * about (CramSay), then words and phrases (CramPlanWords). Left blank, the name is a stand-in until
 * the talking point kept names it (`withThemes`). Without Read & Listen, planning starts at the words
 * and a name is needed. Editing one changes its name, day and language, how formal its talking
 * points and rehearsals are, whether new cards join it, and can delete it.
 */
export function CramEditor({ repo, id, startIn, lines = NO_LINES, canSuggest, serverRegister }: {
  repo: AppRepo;
  id?: string;
  /** The language a new cram starts in, when it's opened for one (Situations' lines); else the last cram's. */
  startIn?: Cram['language'];
  /** Lines got wrong in Situations, for a new cram to start with. */
  lines?: MissedLine[];
  /** Read & Listen is on, so talking points can be written. */
  canSuggest: boolean;
  /** The register Settings holds, for the picker's Default (undefined while unknown). */
  serverRegister?: RegisterLevel;
}) {
  const c = useTheme();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const dark = useColorScheme() === 'dark';
  const router = useRouter();
  const { crams, loaded } = useCrams(repo);
  const { now, dayStartsAtHour: H } = useCramClock(repo);
  const collection = useCollection(repo);
  const editing = id ? crams.find((x) => x.id === id) : undefined;
  const days = dayChoices(now, H);
  const [name, setName] = useState('');
  const [date, setDate] = useState(() => days[1].date);
  const [otherDay, setOtherDay] = useState(false);
  const [addNew, setAddNew] = useState(true);
  const [language, setLanguage] = useState<Cram['language']>(startIn);
  const [register, setRegister] = useState<Cram['register']>();
  const [carry, setCarry] = useState(true);
  const [learn, setLearn] = useState(true);
  const [toGetRight, setToGetRight] = useState(true);
  const [missed, setMissed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // The footer's height: the scroll content is padded by it so Delete cram can scroll clear of Save.
  const [footerHeight, setFooterHeight] = useState(0);
  const [problem, setProblem] = useState<string>();
  /** A failure, shown as an ErrorNote; `problem` is what to fix in what was typed. */
  const [failed, setFailed] = useState<string>();
  const newId = useRef<string | undefined>(undefined);
  const picked = useRef(!!startIn);

  // An edit starts from the cram as saved; a new one in the last cram's language.
  useEffect(() => {
    if (!editing) return;
    setName(editing.name);
    setDate(editing.date);
    setOtherDay(!days.some((d) => d.date === editing.date));
    setAddNew(editing.addNew);
    setLanguage(editing.language);
    setRegister(editing.register);
  }, [editing?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (id || picked.current || !loaded || !collection.loaded) return;
    setLanguage(lastCramLanguage(crams, collection.notes));
  }, [id, loaded, collection.loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const noteIds = useMemo(() => new Set(collection.notes.map((n) => n.id)), [collection.notes]);
  const carried = editing ? undefined : carryOver(crams, noteIds);
  const missedIds = useMissedLately(repo, editing ? undefined : language)
    .filter((nid) => noteIds.has(nid) && !carried?.noteIds.includes(nid))
    .slice(0, MISSED_MAX);
  const languageName = language ? LANGUAGES[language].name : undefined;
  const startLines = editing ? NO_LINES : lines;

  const save = async () => {
    if (busy || deleting) return;
    // No name yet, with talking points to come: a stand-in the one kept replaces (`withThemes`).
    const ideas = !editing && canSuggest && !name.trim();
    const title = ideas ? standInName(languageName) : name;
    // A cram's own day, unchanged, can be kept when it's past (renaming a finished cram).
    const keptDay = !!editing && date === editing.date;
    const wrong = keptDay && title.trim() ? undefined : cramProblem(title, date, now, H);
    if (wrong) { setProblem(wrong); return; }
    haptic.tap();
    setBusy(true);
    setProblem(undefined); setFailed(undefined);
    try {
      if (editing) {
        // A name typed over the stand-in is the owner's: a theme no longer replaces it.
        const renamed = name.trim() !== editing.name;
        await saveCram(repo, { ...editing, name: name.trim(), date, addNew, language, register, ...(renamed ? { untitled: undefined } : {}) });
        // Saved either way; the cram's page runs the cap again and says if it can't.
        capCramCards(repo).catch(() => undefined);
        leaveScreen(router, PRACTICE_PATH);
        return;
      }
      // Kept for a second try: the cram is saved before its words are tagged, so a try that failed
      // part way is finished by the next one rather than making a second cram.
      newId.current ??= cramId(title, date, crams.map((x) => x.id));
      const takeCarried = !!carried && carry && hasLeftovers(carried);
      const learned = carried && learn ? carried.learned : undefined;
      // The words picked up last time that the deck has join the cram, so its talking points use them first.
      const learnedIds = learned && language ? notesForWords(learned.words, lineWordIndex(collection.notes, language)).flatMap((w) => (w.note ? [w.note.id] : [])) : [];
      const started: Cram = {
        id: newId.current,
        name: title.trim(),
        date,
        createdAt: new Date().toISOString(),
        ...(ideas ? { untitled: true } : {}),
        addNew,
        ...(language ? { language } : {}),
        rounds: [],
        ...(takeCarried && carried.noteIds.length ? { carriedIn: carried.noteIds } : {}),
        // Phrases not used and questions not asked last time come back as they were.
        ...(takeCarried && carried.phrases.length ? { phrases: carried.phrases } : {}),
        ...(takeCarried && carried.questions.length ? { questions: carried.questions } : {}),
        ...(learned ? { lastLesson: learned } : {}),
      };
      // Lines not said last time come back as their talking points, which name a cram started with no name (`withThemes`).
      const planned = takeCarried ? withThemes(started, carried.talks) : started;
      const cram = startLines.length && toGetRight ? addMissedLines(planned, startLines).cram : planned;
      const words = [...(takeCarried ? carried.noteIds : []), ...learnedIds, ...(missed ? missedIds : [])];
      await startCram(repo, cram, words, carried && (takeCarried || learned) ? carried.from : undefined);
      capCramCards(repo).catch(() => undefined);
      // Planning opens over its page, so Back or Skip lands there.
      router.replace({ pathname: '/cram', params: { id: cram.id } });
      router.push({ pathname: canSuggest ? '/cram-say' : '/cram-plan-words', params: { id: cram.id } });
    } catch (e) {
      setFailed(failureText(e, { what: "Couldn't save the cram.", next: 'Try again.' }));
      setBusy(false);
    }
  };

  const remove = () => {
    if (!editing) return;
    Alert.alert(`Delete "${editing.name}"?`, 'Only the cram is deleted. Its words and their cards stay in your decks.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (busy || deleting) return;
          setDeleting(true);
          try {
            await deleteCram(repo, editing, cramNotes(editing, collection.notes));
            leaveScreen(router, PRACTICE_PATH);
          } catch (e) {
            setFailed(failureText(e, { what: "Couldn't delete the cram.", next: 'Try again.' }));
            setDeleting(false);
          }
        },
      },
    ]);
  };

  const ready = loaded && collection.loaded && (!id || !!editing);
  const pickDay = (d: string) => { haptic.select(); setOtherDay(false); setDate(d); };
  return (
    <Screen
      title={editing ? 'Edit cram' : 'New cram'}
      largeTitle={false}
      onFooterLayout={setFooterHeight}
      toolbar={(
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button accessibilityLabel="Cancel" onPress={() => leaveScreen(router, PRACTICE_PATH)}>Cancel</Stack.Toolbar.Button>
        </Stack.Toolbar>
      )}
      footer={(
        <>
          {problem ? <Text style={{ ...type.subhead, color: c.danger }}>{problem}</Text> : null}
          {failed ? <ErrorNote message={failed} /> : null}
          <Button label={editing ? 'Save' : 'Next'} onPress={() => void save()} busy={busy} disabled={deleting || !ready || (!editing && canSuggest && !name.trim() && !language)} />
        </>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, padding: space.l, paddingBottom: space.l + footerHeight + bottomPadding, gap: space.l }} keyboardDismissMode="interactive" {...scrollProps}>
        <Card>
          <Field label="What's it for?" value={name} onChangeText={setName} placeholder="e.g. Talking about my weekend" autoFocus={!id} returnKeyType="done" />
          {!editing && canSuggest && !name.trim() ? (
            <Help>{language ? 'Leave it blank to get ideas. The cram is named after the talking point you pick.' : 'Choose a language below to get ideas with no name.'}</Help>
          ) : null}
        </Card>
        <View style={{ gap: space.s }}>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>Day</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {days.map((d) => <Pill key={d.date} label={d.label} selected={!otherDay && date === d.date} onPress={() => pickDay(d.date)} />)}
            <Pill label="Other" icon="calendar" selected={otherDay} onPress={() => { haptic.select(); setOtherDay(true); }} accessibilityLabel="Another day" />
          </View>
          {otherDay ? (
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 44 }}>
                <Text style={{ ...type.body, color: c.text, flex: 1 }}>Day</Text>
                <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.accent}>
                  <DatePicker
                    selection={cramDay({ date })}
                    range={{ start: studyDayStart(now, H) }}
                    displayedComponents={['date']}
                    onDateChange={(d) => setDate(dayKeyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12)))}
                  />
                </Host>
              </View>
            </Card>
          ) : null}
        </View>
        <Card>
          <Select
            label="Language"
            options={[ANY_LANGUAGE, ...CRAM_LANGUAGE_CHOICES.map((x) => x.label)]}
            value={CRAM_LANGUAGE_CHOICES.find((x) => x.code === language)?.label ?? ANY_LANGUAGE}
            onChange={(v) => { picked.current = true; setLanguage(CRAM_LANGUAGE_CHOICES.find((x) => x.label === v)?.code); }}
          />
          <Help>{languageName ? `Only ${languageName} words show up when you add words. New ${languageName} cards join the cram.` : 'Words in every language show up when you add words. New cards join the cram only if they have no language.'}</Help>
        </Card>
        {!editing && (startLines.length || carried || missedIds.length) ? (
          <View style={{ gap: space.s }}>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>Start with</Text>
            <Group>
              {startLines.length ? (
                <CheckboxRow
                  first
                  label={startLines.length === 1 ? '1 line to get right' : `${startLines.length} lines to get right`}
                  detail={startLines.map((l) => l.text).join('\n')}
                  checked={toGetRight}
                  onPress={() => { haptic.select(); setToGetRight(!toGetRight); }}
                />
              ) : null}
              {carried && hasLeftovers(carried) ? (
                <CheckboxRow
                  first={!startLines.length}
                  label={carriedText(carried)}
                  detail={`From "${carried.from.name}"`}
                  checked={carry}
                  onPress={() => { haptic.select(); setCarry(!carry); }}
                />
              ) : null}
              {carried?.learned ? (
                <CheckboxRow
                  first={!startLines.length && !hasLeftovers(carried)}
                  label={learnedText(carried.learned)}
                  detail={[carried.learned.words.join(', '), `From "${carried.from.name}"`].filter(Boolean).join('\n')}
                  checked={learn}
                  onPress={() => { haptic.select(); setLearn(!learn); }}
                />
              ) : null}
              {missedIds.length ? (
                <CheckboxRow
                  first={!startLines.length && !carried}
                  label={`${missedIds.length === 1 ? '1' : missedIds.length} ${languageName ?? ''} ${missedIds.length === 1 ? 'word' : 'words'} you missed recently`.replace(/\s+/g, ' ')}
                  detail="Answered Again in Review, most missed first"
                  checked={missed}
                  onPress={() => { haptic.select(); setMissed(!missed); }}
                />
              ) : null}
            </Group>
          </View>
        ) : null}
        {!editing ? <Help>{canSuggest ? 'Next, say what you want to talk about, then pick its words.' : 'Next, pick its words.'}</Help> : null}
        {editing ? (
          <Group>
            <SwitchRow first label="New cards join it" hint={languageName ? `${languageName} cards you add before the day get this cram's tag.` : "Cards you add before the day get this cram's tag."} value={addNew} onValueChange={setAddNew} />
          </Group>
        ) : null}
        {editing && canSuggest ? (
          <RegisterPicker own={register} settings={serverRegister} onChange={setRegister} />
        ) : null}
        <Help>These words come up for review in time for the cram's day. After that, they go back to their usual schedule.</Help>
        {editing ? <Help>{`Its words have the tag ${cramTag(editing)} in Anki, so Claude can find them too.`}</Help> : null}
        {editing ? <Button variant="destructive" label="Delete cram" onPress={remove} busy={deleting} disabled={busy} /> : null}
      </ScrollView>
    </Screen>
  );
}

