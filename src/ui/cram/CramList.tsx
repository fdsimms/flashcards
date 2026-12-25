import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { failureText } from '../../core/failure';
import { cramLanguageOf, cramNextStep, cramNotes, cramStarting, cramStepText, dayName, finishedCounts, hasTalkLines, isAwaitingFinish, isRunning, type Cram } from '../../core/cram';
import { useApp } from '../AppContext';
import { ghostWords } from '../../core/ghost';
import { haptic } from '../haptics';
import { canListen } from './CramListen';
import { Button, EmptyState, Group, Loading, NavRow, Screen, Section, SECTION_GAP, SwipeAction, SwipeToReveal } from '../kit';
import { SheetScroll, SheetSkeleton } from '../SheetScroll';
import { readable, space } from '../theme';
import { GhostRows } from '../Skeleton';
import { deleteCram, loadCrams, useCollection, useCramClock, useCrams } from '../useCrams';
import { useCramIntroduced } from './useCramIntroduced';

/**
 * Practice, Cram: every cram, the ones coming up first with what's next for each, then those
 * finished. The + button starts one. With none yet, says what a cram is for. A swipe on a row deletes it (after asking), as the
 * editor's Delete does.
 */
export function CramList({ repo }: { repo: NoteStore }) {
  const router = useRouter();
  const { crams, loaded, problem } = useCrams(repo);
  const { now, dayStartsAtHour: H } = useCramClock(repo);
  const collection = useCollection(repo);
  const introduced = useCramIntroduced(repo, collection.cards, now, H);
  const { reader } = useApp();
  const current = crams.filter((x) => !x.finishedAt).sort((a, b) => a.date.localeCompare(b.date));
  const past = crams.filter((x) => x.finishedAt).sort((a, b) => b.date.localeCompare(a.date));
  // The row slid open on its Delete action; one at a time.
  const [openRow, setOpenRow] = useState<string | null>(null);
  const confirmDelete = (cram: Cram) => {
    Alert.alert(`Delete "${cram.name}"?`, 'Only the cram is deleted. Its words and their cards stay in your decks.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            // The words' tag comes off first, so wait for the collection if it hasn't been read yet.
            const notes = collection.loaded ? cramNotes(cram, collection.notes) : cramNotes(cram, await repo.listNotes());
            await deleteCram(repo, cram, notes);
          } catch (e) {
            Alert.alert("Couldn't delete the cram", failureText(e, { next: 'Try again.' }));
          }
        },
      },
    ]);
  };
  const open = (cram: Cram) => { if (openRow === cram.id) { setOpenRow(null); return; } haptic.tap(); router.push({ pathname: '/cram', params: { id: cram.id } }); };
  // What's next, as the cram's page and its Today card say it (`cramNextStep`).
  const detail = (cram: Cram) => {
    if (isAwaitingFinish(cram, now, H)) return hasTalkLines(cram) ? 'Over. Check off the lines you said.' : 'Over. Check off the words you used.';
    if (!isRunning(cram, now, H) || !collection.loaded) return dayName(cram, now, H);
    const notes = cramNotes(cram, collection.notes);
    const language = cramLanguageOf(cram, collection.notes);
    const step = cramNextStep(cram, notes.map((n) => n.id), now, H, { canListen: canListen(reader.api, cram, notes, language, { now, dayStartsAtHour: H }), canRehearse: !!reader.api && !!language, newToStart: cramStarting(cram, collection.notes, collection.cards, introduced, { now, dayStartsAtHour: H }).offered });
    const headline = cramStepText(step, cram, notes.map((n) => n.id), undefined, { now, dayStartsAtHour: H }).headline;
    return `${dayName(cram, now, H)}. ${step.kind === 'done' ? headline : `Next: ${headline}`}.`;
  };
  return (
    <Screen
      title="Cram"
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon="plus" accessibilityLabel="New cram" onPress={() => { haptic.tap(); router.push('/cram-edit'); }} />
        </Stack.Toolbar>
      )}
    >
      {!loaded && problem ? (
        <Loading error={failureText(problem, { what: "Couldn't read your crams.", next: 'Try again.' })} onRetry={() => loadCrams(repo).catch(() => undefined)} />
      ) : !loaded ? (
        <SheetSkeleton gap={SECTION_GAP}>
          <GhostRows count={2} row={(i) => ({ icon: { name: 'calendar' }, detail: ghostWords(46 - i * 8) })} />
          <Section title="Finished"><GhostRows count={5} row={(i) => ({ detail: ghostWords(38 + (i % 3) * 4) })} /></Section>
        </SheetSkeleton>
      ) : !crams.length ? (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <EmptyState icon="calendar" title="No crams yet" body="Get ready for a day you'll speak the language, e.g. a lesson or a trip: collect the words, questions and things to talk about, and practice them before the day. The words come up for review by then too.">
            <Button label="New cram" onPress={() => { haptic.tap(); router.push('/cram-edit'); }} />
          </EmptyState>
        </ScrollView>
      ) : (
      <SheetScroll gap={SECTION_GAP}>
        {current.length ? (
          <Group>
            {current.map((cram, i) => (
              <CramSwipe key={cram.id} cram={cram} open={openRow === cram.id} onOpenChange={(o) => setOpenRow(o ? cram.id : null)} onDelete={confirmDelete}>
                <NavRow first={i === 0} icon={{ name: 'calendar' }} label={cram.name} detail={detail(cram)} onPress={() => open(cram)} />
              </CramSwipe>
            ))}
          </Group>
        ) : null}
        {past.length ? (
          <Section title="Finished">
            <Group>
              {past.map((cram, i) => (
                <CramSwipe key={cram.id} cram={cram} open={openRow === cram.id} onOpenChange={(o) => setOpenRow(o ? cram.id : null)} onDelete={confirmDelete}>
                  <NavRow
                    first={i === 0}
                    label={cram.name}
                    detail={`${dayName(cram, now, H)}. ${finishedCounts(cram).text}`}
                    onPress={() => open(cram)}
                  />
                </CramSwipe>
              ))}
            </Group>
          </Section>
        ) : null}
      </SheetScroll>
      )}
    </Screen>
  );
}

/** A cram's row, slid left to show Delete; a full swipe asks to delete it. */
function CramSwipe({ cram, open, onOpenChange, onDelete, children }: {
  cram: Cram; open: boolean; onOpenChange: (open: boolean) => void; onDelete: (cram: Cram) => void; children: React.ReactNode;
}) {
  return (
    <SwipeToReveal
      open={open}
      onOpenChange={onOpenChange}
      onFullSwipe={() => onDelete(cram)}
      action={<SwipeAction destructive icon="trash" label="Delete" accessibilityLabel={`Delete "${cram.name}"`} onPress={() => { onOpenChange(false); onDelete(cram); }} />}
    >
      {children}
    </SwipeToReveal>
  );
}
