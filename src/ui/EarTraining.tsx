import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { addEarCards } from '../anki/earCards';
import { refreshFromKeptCollection } from '../anki/transfer';
import { failureText } from '../core/failure';
import { EAR_DECK, EAR_MODE_TITLES, EAR_MODES, earStarted, earStarts, earToAdd, keySteps, KNOWS_KEY } from '../tools/earTraining/cards';
import { EAR_QUESTIONS, stepsOf, type EarGroup, type EarMode } from '../tools/earTraining/questions';
import { useApp } from './AppContext';
import { forgetEarChoice, setEarOn, useEarChoice } from './earChoice';
import { Form } from './Ghost';
import { haptic } from './haptics';
import { Button, ErrorNote, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, SwitchRow } from './kit';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { usePaper } from './theme';
import { SAMPLE_EAR_SECTIONS, useEarCards } from './useEarCards';

/**
 * Ear training's cards (src/tools/earTraining/cards.ts): what they'd ask and where each ladder starts, to add them; then
 * each group of steps with the one it's on and how many are known. Nothing is written until Add now.
 */
export function EarTraining({ onStart, onGroup }: {
  /** Opens the list of a ladder's steps, to pick where it starts. */
  onStart: (mode: EarMode) => void;
  /** Opens a group's own steps. */
  onGroup: (mode: EarMode, group: EarGroup) => void;
}) {
  const c = usePaper();
  const { repo, decks, refresh } = useApp();
  const choice = useEarChoice();
  const { notes, sections, error, retry, reload } = useEarCards();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const busy = useRef(false);
  useEffect(() => forgetEarChoice, []);

  const started = useMemo(() => earStarted(notes ?? []), [notes]);
  const starts = earStarts(choice, started);
  // Until the cards are read, the deck list says whether there are any: their steps are drawn then, or else what there is to choose.
  const loading = !notes;
  const added = loading && decks.some((d) => d.deck === EAR_DECK);
  const listed = added ? SAMPLE_EAR_SECTIONS : sections;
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
      reload();
      busy.current = false;
      setProgress(null);
    }
  };

  return (
    <Screen
      title="Ear training"
      {...sheetFooter(c, (missing && !(loading && error)) || progress ? (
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
        {loading && error ? <Loading error={error} onRetry={retry} /> : (
          <Form loading={loading} gap={SECTION_GAP}>
            {error ? <ErrorNote message={error} onRetry={retry} /> : null}
            <Section>
              <Help>{`Each card plays ${EAR_QUESTIONS} chords or notes in different keys and asks which one you heard. Then you rate it.`}</Help>
              <Help>{"It comes back when it's due, at least once a week. Each step starts once you know the one it builds on."}</Help>
            </Section>
            {listed.map((sec, i) => (
              <Section key={sec.mode} title={sec.title} footer={i === listed.length - 1 ? <Help>The number is how many of the steps you know well.</Help> : undefined}>
                <Group>
                  {sec.groups.map((g, n) => <NavRow key={g.group} first={n === 0} label={g.title} value={`${g.known} of ${g.rows.length}`} detail={g.detail} onPress={() => onGroup(sec.mode, g.group)} />)}
                </Group>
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
                    {at !== undefined ? <NavRow first={begun} label="Start at" value={at < keySteps(mode) ? `Step ${at + 1}` : `After step ${at}`} detail={at < keySteps(mode) ? steps[at].title : KNOWS_KEY[mode]} onPress={() => onStart(mode)} /> : null}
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
