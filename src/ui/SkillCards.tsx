import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { cardHistory } from '../anki/cardHistory';
import { markSkillsLookedAt } from './inboxStore';
import { addSkillCards, canWriteWords, deleteSkillCards, missingDrafts, missingWordDrafts, SkillsRefused, setSkillsPaused, setStepStopped } from '../anki/skillCards';
import { DEFAULT_SKILL_SETTINGS, skillsPausedIn, type SkillSettings } from '../anki/skillSettings';
import { refreshFromKeptCollection } from '../anki/transfer';
import { studyDayStart } from '../core/day';
import { failureText } from '../core/failure';
import { ghostWords } from '../core/ghost';
import { retrievability } from '../core/order';
import { isInProgress } from '../core/progress';
import { paramsForDeck } from '../core/scheduler';
import { isDrillNote } from '../core/skillTag';
import type { Note } from '../core/types';
import { SKILL_WORD_NOTE_TYPE } from '../tools/skillWords';
import { neededByCard, skillCardStates } from '../tools/skillRelease';
import { cleanWeeks, drillCapped, DRILL_STEPS, framesRowDetail, languageOfDeck, SKILL_TAG, SKILLS_SUBDECK, skillGroups, skillSections, type SkillSection } from '../tools/skills';
import { useApp } from './AppContext';
import { FormsFillRow } from './FormsFillRow';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { SkillRowView } from './SkillRowView';
import { HoldStrip } from './HoldUndo';
import { useMaintainedDecks } from './maintainingPref';
import { Form, Unread } from './Ghost';
import { haptic } from './haptics';
import { Button, Card, EmptyState, ErrorNote, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, SwitchRow, Text } from './kit';
import { space, type, usePaper } from './theme';
import { takesWordsWithoutCard, uncheckedTakes } from '../tools/takesCards';
import { categoryTag, MIN_FILLERS, onFramesChanged } from '../tools/frames';

/**
 * Skill cards (src/tools/skills.ts, src/anki/skillCards.ts), from a deck's options: how the deck's
 * skills are doing (each drill step's next review and FSRS's chance of recall, what's still locked),
 * then what adding them puts in the deck, group by group, with a sample of how a drill card reads in
 * Anki on the computer. Three separate controls, saved in the collection so the server reads them
 * (src/anki/skillSettings.ts): the master switch (off suspends the deck's skill cards), which skills
 * are on, and whether the server adds the cards of those by itself. Nothing is written to the deck
 * until Add now or the server's job; a switch is the approval for the server's.
 */
export function SkillCards({ deck, onDone, onFrames, onTakes }: { deck: string; onDone: () => void; /** Opens the Sentence frames screen for the deck. */ onFrames?: () => void; /** Opens the check of takes sentences (TakesCheck.tsx). */ onTakes: () => void }) {
  const c = usePaper();
  const { repo, refresh, undo, decks } = useApp();
  const found = useMemo(() => languageOfDeck(deck), [deck]);
  // The frames in use change when one is saved on the Sentence frames screen above this one: the groups follow.
  const [framesVersion, setFramesVersion] = useState(0);
  useEffect(() => onFramesChanged(() => setFramesVersion((v) => v + 1)), []);
  const groups = useMemo(() => (found ? skillGroups(found.language) : []), [found, framesVersion]);
  const framesDetail = useMemo(() => (found ? framesRowDetail(found.language) : undefined), [found, framesVersion]);
  const [settings, setSettings] = useState<SkillSettings>(DEFAULT_SKILL_SETTINGS);
  // Its language is being maintained, so none are added by themselves (src/core/maintaining.ts).
  const maintaining = useMaintainedDecks()(deck);
  const [notes, setNotes] = useState<Note[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const busy = useRef(false);
  const [sections, setSections] = useState<SkillSection[]>([]);
  const [loads, setLoads] = useState(0);
  // Whether the deck has been read: until then there are no notes to say what's missing from.
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The note whose step is being stopped or started again, and whether the skill cards are being deleted.
  const [changing, setChanging] = useState<string>();
  const [deleting, setDeleting] = useState(false);
  // Whether the collection has the note type the words are written in; without it the cards are added and the words aren't.
  const [canWords, setCanWords] = useState(true);
  // The deck's skill cards, read again after an Add.
  useEffect(() => {
    let live = true;
    (async () => {
      const [notes, cards, params, settings, saved, noteTypes] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listDeckParams(), repo.collectionSettings(), repo.ankiSkillSettings(), repo.listNoteTypes()]);
      const now = new Date();
      const H = settings.dayStartsAtHour;
      const today = studyDayStart(now, H).getTime();
      // What each card waits for, worked out as the next review session does.
      const states = skillCardStates({ cards, notes: new Map(notes.map((n) => [n.id, n])), paused: (d) => skillsPausedIn(d, saved) });
      const waits = new Map(states.map(({ state }) => [state.id, state]));
      const needs = neededByCard(states);
      const skillNotes = new Map(notes.filter((n) => n.tags.includes(SKILL_TAG) && (n.deck === deck || n.deck.startsWith(`${deck}::`))).map((n) => [n.id, n]));
      const info = await Promise.all(cards.filter((cd) => skillNotes.has(cd.noteId) && !cd.retired).map(async (cd) => {
        const n = skillNotes.get(cd.noteId)!;
        const r = retrievability(cd, now, paramsForDeck(n.deck, params)?.weights ?? []);
        // A drill card's run of clean weeks, from every device's answers: six or more offers Stop practicing.
        const weeks = isDrillNote(n) && drillCapped(n.tags) && cd.sched.state === 2 ? cleanWeeks(await cardHistory(repo, cd).catch(() => []), H) : undefined;
        return {
          noteId: n.id, weeks,
          tags: n.tags, suspended: !!cd.suspended, started: cd.sched.state !== 0, settled: cd.sched.state !== 0 && !isInProgress(cd),
          dueInDays: Math.round((studyDayStart(new Date(cd.sched.due), H).getTime() - today) / 86_400_000),
          percent: r === undefined ? undefined : Math.round(r * 100),
          missing: waits.get(cd.id)?.missing, needs: needs.get(cd.id),
        };
      }));
      if (live) { setSections(skillSections(info)); setNotes(notes); setCanWords(canWriteWords(noteTypes.get(SKILL_WORD_NOTE_TYPE))); setSettings(saved.get(deck) ?? DEFAULT_SKILL_SETTINGS); setReady(true); setLoadError(null); }
    })().catch((e) => { if (live) setLoadError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, loads, undo.version]);
  useFocusEffect(useCallback(() => setLoads((n) => n + 1), []));
  const onGroups = groups.filter((g) => !settings.off.includes(g.id)).map((g) => g.id);
  const drafts = useMemo(() => (found ? missingDrafts(notes, found.language, found.name, onGroups) : []), [notes, found, settings.off, framesVersion]);
  const missing = drafts.length;
  // The words the skills that are on need (the months and weekdays for dates) that the deck doesn't have: added with the cards.
  const missingWords = useMemo(() => (found && canWords ? missingWordDrafts(notes, deck, found.language, onGroups).length : 0), [notes, found, deck, settings.off, canWords, framesVersion]);
  const unwritable = useMemo(() => (found && !canWords ? missingWordDrafts(notes, deck, found.language, onGroups).length : 0), [notes, found, deck, settings.off, canWords, framesVersion]);
  const skillCount = useMemo(() => notes.filter((n) => n.tags.includes(SKILL_TAG) && (n.deck === deck || n.deck.startsWith(`${deck}::`))).length, [notes, deck]);
  const unchecked = useMemo(() => uncheckedTakes(notes, deck).length, [notes, deck]);
  const takesWaiting = useMemo(() => takesWordsWithoutCard(notes, deck), [notes, deck]);
  const sample = DRILL_STEPS.find((s) => !settings.off.includes(s.group));
  const subdeck = `${deck.split('::').pop()}::${SKILLS_SUBDECK}`;
  // While the deck is read: whether it has skill cards to list is known from the decks there are.
  const listed = ready ? sections : decks.some((d) => d.deck === `${deck}::${SKILLS_SUBDECK}`) ? SAMPLE_SECTIONS : [];

  // Saves the deck's settings in the collection first, then shows them; a failed save puts the old ones back.
  const save = async (next: SkillSettings) => {
    const before = settings;
    setSettings(next);
    try {
      if (!(await repo.setAnkiSkillSettings(deck, next))) throw new SkillsRefused(`Anki doesn't have a deck called "${deck}" yet. Sync with your Anki server, then try again.`);
    } catch (e) {
      setSettings(before);
      Alert.alert("Couldn't save skill card settings", failureText(e, { next: 'Try again.' }));
      return false;
    }
    return true;
  };

  const setOn = async (on: boolean) => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (!(await save({ ...settings, on }))) return;
      const { dayStartsAtHour } = await repo.collectionSettings();
      await setSkillsPaused(repo, deck, !on, new Date(), dayStartsAtHour);
      await refresh();
      setLoads((n) => n + 1);
    } catch (e) {
      Alert.alert(on ? "Couldn't resume skill cards" : "Couldn't pause skill cards", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
    }
  };

  // Stop practicing or Start again on one step's row: its note's tag and its card's suspension (`setStepStopped`).
  const setStopped = async (noteId: string, stop: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setChanging(noteId);
    try {
      const { dayStartsAtHour } = await repo.collectionSettings();
      await setStepStopped(repo, noteId, stop, !settings.on, new Date(), dayStartsAtHour);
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

  const confirmDelete = () => Alert.alert(
    `Delete ${skillCount} skill ${skillCount === 1 ? 'card' : 'cards'}?`,
    "They're removed from Anki too, with their review history, and automatic adding turns off. The words added for them stay in your deck. You can undo this until the next sync.",
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: () => void (async () => {
          if (busy.current) return;
          busy.current = true;
          setDeleting(true);
          try {
            // One change on Undo, which puts the cards back and automatic adding as it was.
            const { change } = await deleteSkillCards(repo, deck, () => save({ ...settings, auto: false }));
            undo.record(change, { strip: true });
            await refresh();
            haptic.success();
            setLoads((n) => n + 1);
          } catch (e) {
            Alert.alert("Couldn't delete skill cards", failureText(e, { next: 'Try again.' }));
          } finally {
            busy.current = false;
            setDeleting(false);
          }
        })(),
      },
    ],
  );

  // Every language deck but English has the row: the screen it opens is also where the learner writes frames of their own.
  const framesRow = onFrames && found && framesDetail ? (
    <Section footer={<Help>Sentence patterns with a word in the slot, in themes you can switch on and off.</Help>}>
      <Group>
        <NavRow first label="Sentence frames" detail={framesDetail} onPress={onFrames} />
      </Group>
    </Section>
  ) : null;

  // Words that say what they take: the sentences Claude has written wait to be checked, and with none waiting, how to get them.
  const takesRow = unchecked ? (
    <Section footer={<Help>Claude wrote these sentences for words that take a case or a preposition. You choose which ones become cards.</Help>}>
      <Group>
        <NavRow first label="What your words take" detail={`${unchecked} ${unchecked === 1 ? 'word' : 'words'} to check`} onPress={onTakes} />
      </Group>
    </Section>
  ) : takesWaiting ? (
    <Section title="What your words take">
      <Help>{`${takesWaiting} ${takesWaiting === 1 ? 'word says' : 'words say'} which case or preposition ${takesWaiting === 1 ? 'it takes' : 'they take'}. To practice using ${takesWaiting === 1 ? 'it' : 'them'} in sentences, ask Claude, with your Franki connector, to write cards for what your words take.`}</Help>
    </Section>
  ) : null;

  const add = async () => {
    if (!found || busy.current || !(missing || missingWords)) return;
    busy.current = true;
    setProgress({ done: 0, total: missing + missingWords });
    try {
      const { dayStartsAtHour } = await repo.collectionSettings();
      const got = await addSkillCards(repo, {
        deck, language: found.language, languageName: found.name, groups: onGroups,
        dayStartsAtHour, refresh: () => refreshFromKeptCollection(repo), onProgress: (done, total) => setProgress({ done, total }),
      });
      await refresh();
      // Cards added here, with the learner looking, aren't new to Needs a look.
      void markSkillsLookedAt(deck);
      haptic.success();
      const parts = [`${got.added} ${got.added === 1 ? 'card is' : 'cards are'} in "${got.deck}".`];
      if (got.words) parts.push(`${got.words} ${got.words === 1 ? 'word' : 'words'} the drills need ${got.words === 1 ? 'was' : 'were'} added there too, and some come up in your new cards every day until you know them.`);
      if (got.wordsSkipped) parts.push(`${got.wordsSkipped} ${got.wordsSkipped === 1 ? 'word' : 'words'} couldn't be added because your collection has no ${SKILL_WORD_NOTE_TYPE} note type. The steps that use them start once you've added those words and know them well.`);
      if (got.skipped) parts.push(`${got.skipped} ${got.skipped === 1 ? 'was' : 'were'} there already.`);
      if (got.upgraded) parts.push(`${got.upgraded} of the cards already there ${got.upgraded === 1 ? 'was' : 'were'} updated to the new look.`);
      parts.push('Later steps start once you know the earlier ones.');
      setLoads((n) => n + 1);
      Alert.alert('Skill cards added', parts.join(' '), [{ text: 'OK', onPress: onDone }]);
    } catch (e) {
      Alert.alert("Couldn't add skill cards", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      setProgress(null);
    }
  };

  return (
    <Screen
      floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}
      title="Skill cards"
      largeTitle={false}
      {...sheetFooter(c, found && groups.length && ready && settings.on && (missing || missingWords || progress) ? (
        <Button
          label={addLabel(missing, missingWords)}
          busy={!!progress}
          busyLabel={progress ? `Adding ${progress.done} of ${progress.total}` : undefined}
          disabled={!(missing || missingWords)}
          onPress={() => void add()}
        />
      ) : null)}
    >
      <SheetScroll gap={SECTION_GAP}>
        {!found ? (
          <Help>{"This deck's name doesn't say which language it's in. Skill cards need a deck named after its language, e.g. Thai or Polski."}</Help>
        ) : !groups.length ? (
          <>
            <EmptyState icon="square.stack.3d.up" title={`No skill cards for ${found.name} yet`} />
            {framesRow}
            {takesRow}
            <FormsFillRow language={found.language} />
          </>
        ) : !ready && loadError ? <Loading error={loadError} onRetry={() => { setLoadError(null); setLoads((n) => n + 1); }} /> : (
          <>
            {loadError ? <ErrorNote message={loadError} onRetry={() => { setLoadError(null); setLoads((n) => n + 1); }} /> : null}
            <Form loading={!ready} gap={SECTION_GAP}>
            {listed.map((sec, si) => (
              <Section key={sec.title} title={sec.title} unread={!ready} footer={si === listed.length - 1 ? <Help>{"The bar shows how well you know each skill. A drill card comes back at least once a week. When a step asks everything the steps before it did, those are set aside once it's going well."}</Help> : undefined}>
                <View>
                  <Unread>{sec.rows.map((row, i) => <SkillRowView key={row.title} row={row} first={i === 0} changing={changing} onAction={(noteId, stop) => void setStopped(noteId, stop)} />)}</Unread>
                </View>
              </Section>
            ))}
            {framesRow}
            {takesRow}
            <Section title="Skill cards">
              <Group>
                <SwitchRow
                  first
                  label="Skill cards"
                  hint={`Turn off to suspend every skill card in "${subdeck}" and stop adding more. Turning it back on resumes them.`}
                  value={settings.on}
                  onValueChange={(on) => void setOn(on)}
                />
              </Group>
            </Section>
            <Section
              title="Skills in this deck"
              footer={(
                <>
                  <Help>{`Skill cards go into "${subdeck}" and come up in your reviews like any other card. A drill card asks a few questions, then you rate it. Each step starts once you know the one before. Turning a skill off stops new cards. Ones already added stay.`}</Help>
                  {groups.some((g) => ['time', 'numbers', 'dates', 'money'].includes(g.id) && !settings.off.includes(g.id)) ? (
                    <Help>{canWords
                      ? `These skills also add the words their drills use (months, day numbers, currency) to "${subdeck}"${missingWords ? ` (${missingWords} now)` : ''}, and a few come up as new cards each day. A drill waits until you know its words well, with each one's next review a week or more away.`
                      : `Your collection has no ${SKILL_WORD_NOTE_TYPE} note type, so the words these drills use can't be added${unwritable ? ` (${unwritable} words)` : ''}. A drill waits until you've added its words and know them well.`}</Help>
                  ) : null}
                  {groups.some((g) => g.id === 'contrast' && !settings.off.includes(g.id)) ? (
                    <Help>A Which word fits card starts once you know each of its words well.</Help>
                  ) : null}
                  {groups.some((g) => g.id.startsWith('frames-') && !settings.off.includes(g.id)) ? (
                    <Help>{`A Sentence frames card starts once you know ${MIN_FILLERS} words of the kind it takes, marked with a tag such as ${categoryTag('place')}. Each time it comes up it asks for a different one.`}</Help>
                  ) : null}
                </>
              )}
            >
              <Group>
                {groups.map((g, i) => (
                  <SwitchRow
                    key={g.id}
                    first={i === 0}
                    label={g.title}
                    hint={g.detail}
                    value={!settings.off.includes(g.id)}
                    onValueChange={(on) => void save({ ...settings, off: on ? settings.off.filter((o) => o !== g.id) : [...settings.off, g.id].sort() })}
                  />
                ))}
              </Group>
            </Section>
            <Section
              footer={(
                <>
                  {!settings.on ? (
                    <Help>Skill cards are paused. Nothing is added until you turn them back on.</Help>
                  ) : maintaining && (missing || missingWords) ? (
                    <Help>{`You're maintaining ${found.name}, so cards you add now wait until you switch to Learning.`}</Help>
                  ) : settings.auto && (missing || missingWords) ? (
                    <Help>{`${addNouns(missing, missingWords)} will be added by your server after your next sync.`}</Help>
                  ) : null}
                </>
              )}
            >
              <Group>
                <SwitchRow
                  first
                  label="Add new skill cards automatically"
                  hint={maintaining
                    ? `None while you're maintaining ${found.name}. They start again when you switch to Learning.`
                    : 'After each sync, your server adds new cards for the skills that are on. When this is off, add them with the button below.'}
                  value={settings.auto}
                  onValueChange={(auto) => void save({ ...settings, auto })}
                />
              </Group>
            </Section>
            </Form>
            <FormsFillRow language={found.language} />
            <Section footer={<Help>{`${subdeck} uses Anki's Default options preset, as any new deck does. To give it its own limits, change its preset in Anki on your computer.`}</Help>}>
              {sample ? (
                <Card style={{ gap: space.xs }}>
                  <Text style={{ ...type.overline, color: c.textSecondary }}>In Anki on your computer, a drill card reads</Text>
                  <Text style={{ ...type.headline, color: c.text }}>{`${found.name} · ${sample.title}`}</Text>
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{`${sample.selfCheck} Then you rate it yourself.`}</Text>
                </Card>
              ) : null}
            </Section>
            {skillCount ? <Button label="Delete skill cards…" variant="destructive" busy={deleting} onPress={confirmDelete} /> : null}
          </>
        )}
      </SheetScroll>
    </Screen>
  );
}

/** Two skills' worth of steps, for the lists while the deck is read. */
const SAMPLE_SECTIONS: SkillSection[] = [[14, 18, 12, 16], [16, 11, 19]].map((rows, i) => ({
  title: ghostWords(8 + i), rows: rows.map((n) => ({ title: ghostWords(n), detail: 'Next in 4 days', meter: 50, locked: false })),
}));

/** "3 cards and 19 words", for the button and the line under it. */
function addNouns(cards: number, words: number): string {
  const parts = [cards ? `${cards} ${cards === 1 ? 'card' : 'cards'}` : '', words ? `${words} ${words === 1 ? 'word' : 'words'}` : ''].filter(Boolean);
  return parts.join(' and ');
}

const addLabel = (cards: number, words: number) => `Add ${addNouns(cards, words)} now`;
