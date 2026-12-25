import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { addEarCards } from '../anki/earCards';
import { setStepStopped } from '../anki/skillCards';
import { DEFAULT_SKILL_SETTINGS, skillsPausedIn } from '../anki/skillSettings';
import { refreshFromKeptCollection } from '../anki/transfer';
import { failureText } from '../core/failure';
import type { Note } from '../core/types';
import { EAR_DECK, EAR_MODE_TITLES, EAR_MODES, EAR_STEPS, earSections, earStarted, earStarts, earStepOf, earToAdd } from '../tools/earTraining/cards';
import { EAR_QUESTIONS, stepsOf, type EarMode } from '../tools/earTraining/questions';
import type { SkillSection } from '../tools/skills';
import { useApp } from './AppContext';
import { forgetEarChoice, setEarOn, useEarChoice } from './earChoice';
import { Form, Unread } from './Ghost';
import { haptic } from './haptics';
import { Button, ErrorNote, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, SwitchRow } from './kit';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { skillCardInfo } from './skillCardInfo';
import { SkillRowView } from './SkillRowView';
import { usePaper } from './theme';

/** Both ladders' steps, for the lists while the cards are read. */
const SAMPLE_SECTIONS: SkillSection[] = EAR_MODES.map((mode) => ({
  title: EAR_MODE_TITLES[mode], rows: EAR_STEPS.filter((s) => s.mode === mode).map((s) => ({ title: s.title, detail: 'Next in 4 days', meter: 50, locked: false })),
}));

/**
 * Ear training's cards (src/tools/earTraining/cards.ts): what they'd ask and where each ladder starts, to add them; then
 * each step with when it's next due and how well it's known. Nothing is written until Add now.
 */
export function EarTraining({ onStart }: { /** Opens the list of a ladder's steps, to pick where it starts. */ onStart: (mode: EarMode) => void }) {
  const c = usePaper();
  const { repo, decks, refresh, undo } = useApp();
  const choice = useEarChoice();
  const [notes, setNotes] = useState<Note[]>();
  const [sections, setSections] = useState<SkillSection[]>([]);
  const [paused, setPaused] = useState(false);
  const [loads, setLoads] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  // The note whose step is being stopped or started again.
  const [changing, setChanging] = useState<string>();
  const busy = useRef(false);
  useEffect(() => forgetEarChoice, []);
  useFocusEffect(useCallback(() => setLoads((n) => n + 1), []));
  useEffect(() => {
    let live = true;
    (async () => {
      const [all, cards, params, settings, saved] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listDeckParams(), repo.collectionSettings(), repo.ankiSkillSettings()]);
      const mine = all.filter((n) => earStepOf(n.tags));
      const info = await skillCardInfo(repo, { notes: new Map(mine.map((n) => [n.id, n])), cards, params, dayStartsAtHour: settings.dayStartsAtHour, now: new Date() });
      if (!live) return;
      setSections(earSections(info));
      setPaused(mine.some((n) => skillsPausedIn(n.deck, saved)));
      setNotes(mine);
      setLoadError(null);
    })().catch((e) => { if (live) setLoadError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, loads, undo.version]);
  const retry = () => { setLoadError(null); setLoads((n) => n + 1); };

  const started = useMemo(() => earStarted(notes ?? []), [notes]);
  const starts = earStarts(choice, started);
  // Until the cards are read, the deck list says whether there are any: their steps are drawn then, or else what there is to choose.
  const loading = !notes;
  const added = loading && decks.some((d) => d.deck === EAR_DECK);
  const listed = added ? SAMPLE_SECTIONS : sections;
  const missing = added ? 0 : earToAdd(starts, notes ?? []).length;
  // A ladder that already starts at its first step has nothing left to choose.
  const choosable = added ? [] : EAR_MODES.filter((m) => started[m] !== 0);

  const add = async () => {
    if (busy.current || loading || !missing) return;
    busy.current = true;
    setProgress({ done: 0, total: missing });
    try {
      const { dayStartsAtHour } = await repo.collectionSettings();
      const got = await addEarCards(repo, { starts, dayStartsAtHour, refresh: () => refreshFromKeptCollection(repo), onProgress: (done, total) => setProgress({ done, total }) });
      haptic.success();
      forgetEarChoice();
      Alert.alert('Ear training cards added', `${got.added} ${got.added === 1 ? 'card is' : 'cards are'} in "${got.deck}". Later steps start once you know the earlier ones.`);
    } catch (e) {
      Alert.alert("Couldn't add ear training cards", failureText(e, { next: 'Try again.' }));
    } finally {
      // After a failure too: the ones added before it are in the deck.
      await refresh();
      setLoads((n) => n + 1);
      busy.current = false;
      setProgress(null);
    }
  };

  // Stop practicing or Start again on one step's row, as in Skill cards.
  const setStopped = async (noteId: string, stop: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setChanging(noteId);
    try {
      const { dayStartsAtHour } = await repo.collectionSettings();
      await setStepStopped(repo, noteId, stop, paused, new Date(), dayStartsAtHour);
      haptic.success();
      await refresh();
      setLoads((n) => n + 1);
    } catch (e) {
      Alert.alert(stop ? "Couldn't stop practicing this step" : "Couldn't start this step again", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      setChanging(undefined);
    }
  };

  return (
    <Screen
      title="Ear training"
      {...sheetFooter(c, (missing && !(loading && loadError)) || progress ? (
        <Form loading={loading} gap={0} quiet><Button
          unread
          label={`Add ${missing} ${missing === 1 ? 'card' : 'cards'} now`}
          busy={!!progress}
          busyLabel={progress ? `Adding ${progress.done} of ${progress.total}` : undefined}
          onPress={() => void add()}
        /></Form>
      ) : null)}
    >
      <SheetScroll gap={SECTION_GAP}>
        {loading && loadError ? <Loading error={loadError} onRetry={retry} /> : (
          <Form loading={loading} gap={SECTION_GAP}>
            {loadError ? <ErrorNote message={loadError} onRetry={retry} /> : null}
            <Section>
              <Help>{`Each card plays ${EAR_QUESTIONS} chords or notes in different keys and asks which one you heard. Then you rate it.`}</Help>
              <Help>{"It comes back when it's due, at least once a week. Each step starts once you know the one before."}</Help>
            </Section>
            {listed.map((sec, i) => (
              <Section key={sec.title} title={sec.title} footer={i === listed.length - 1 ? <Help>The bar shows how well you know each step.</Help> : undefined}>
                <View>
                  <Unread>{sec.rows.map((row, r) => <SkillRowView key={row.title} row={row} first={r === 0} changing={changing} onAction={(noteId, stop) => void setStopped(noteId, stop)} />)}</Unread>
                </View>
              </Section>
            ))}
            {choosable.map((mode, i) => {
              const at = starts[mode];
              const steps = stepsOf(mode);
              const begun = started[mode] !== undefined;
              return (
                <Section
                  key={mode}
                  title={begun ? `Earlier ${EAR_MODE_TITLES[mode].toLowerCase()}` : undefined}
                  footer={begun
                    ? <Help>To practice an easier step, start earlier. The steps in between are added too.</Help>
                    : i === choosable.length - 1 ? <Help>{`Steps before the one you start at aren't added. The cards go in ${sections.length ? 'the same deck' : `a new deck, "${EAR_DECK}"`}.`}</Help> : undefined}
                >
                  <Group>
                    {begun ? null : <SwitchRow first label={EAR_MODE_TITLES[mode]} hint={`${steps.length} steps`} value={at !== undefined} onValueChange={(on) => setEarOn(mode, on)} />}
                    {at !== undefined ? <NavRow first={begun} label="Start at" value={`Step ${at + 1}`} detail={steps[at].title} onPress={() => onStart(mode)} /> : null}
                  </Group>
                </Section>
              );
            })}
          </Form>
        )}
      </SheetScroll>
    </Screen>
  );
}
