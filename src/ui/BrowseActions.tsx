import { router } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { showActionSheet } from './actionSheet';
import { runBulkActionRecorded } from '../anki/browseActionService';
import type { RecordedChange } from '../anki/changeUndo';
import type { NoteStore } from '../anki/noteService';
import { allSuspended, repositionProblem, tagsTyped, type BulkAction } from '../core/browseActions';
import { flagNames } from '../core/cardState';
import { failureText, NOT_IN_ANKI } from '../core/failure';
import type { Card } from '../core/types';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import { keepBrowseScope, scopeLabel } from './browseScope';
import { DueDateSheet } from './DueDateSheet';
import { haptic } from './haptics';
import { Button, Field, Group, SwitchRow, Text } from './kit';
import type { SelectAction } from './SelectBar';
import { useLasting } from './useLasting';
import type { UndoState } from './useUndo';
import { space, type, useTheme } from './theme';

/** The bar's buttons that change the notes picked: Suspend (or Unsuspend), Tags and More. */
type BarButton = 'suspend' | 'tags' | 'more';

/**
 * Browse's Select mode actions (src/anki/browseActionService.ts): the bar's Suspend, Tags and More,
 * their sheets and prompts (Set due date's is DueDateSheet, which Browse puts in its footer), Reposition's panel (which takes the bar's place while it's open), the line
 * saying what the last action did, and Undo for it until the selection changes. `reload` reads the
 * notes and cards again after a change. Browse calls `selectionChanged` when the learner picks or drops
 * a note, not when a note leaves the list: a note moved out of the deck being browsed still has its Undo.
 */
export function useBrowseActions({ repo, undo: appUndo, flagLabels, picked, cardsOf, dayStartsAtHour, reload }: {
  /** The flags' own names (`flagName`). */
  flagLabels: Record<string, string> | undefined;
  repo: NoteStore & Pick<AnkiLink, 'ankiDecks'>;
  /** The app's Undo (useUndo.ts): each action joins it, and the line's Undo takes it back through it. */
  undo: UndoState;
  /** The notes picked, in Browse's order. */
  picked: string[];
  /** A note's cards, as Browse has them. */
  cardsOf: (noteId: string) => Card[];
  dayStartsAtHour: number;
  reload: () => Promise<void>;
}) {
  const [status, setStatus] = useState<{ text: string; change?: RecordedChange }>();
  const [repositioning, setRepositioning] = useState(false);
  // Set due date's sheet: open, and how many times it has opened, so each opening starts empty.
  const [dating, setDating] = useState({ open: false, opened: 0 });
  const busy = useRef(false);
  // The bar's button whose action is being written, shown on it once that takes a moment.
  const [writing, setWriting] = useState<BarButton | null>(null);
  const shown = useLasting(writing !== null) ? writing : null;
  // A new selection is a new subject: the last action's line and its Undo go.
  const selectionChanged = useCallback(() => { setStatus(undefined); setRepositioning(false); }, []);

  const run = useCallback(async (action: BulkAction, from: BarButton = 'more') => {
    if (busy.current || !picked.length) return;
    busy.current = true;
    setWriting(from);
    try {
      // After the answers Review has shown but not yet written (src/core/writeQueue.ts).
      await reviewWrites.idle();
      const { result: r, change } = await runBulkActionRecorded(repo, picked, action, { now: new Date(), dayStartsAtHour });
      haptic.success();
      appUndo.record(change);
      setStatus({ text: r.summary, change });
      if (r.ankiError) Alert.alert("Couldn't save this change for Anki", failureText(r.ankiError, { next: NOT_IN_ANKI }));
    } catch (e) {
      Alert.alert("Couldn't change these notes", failureText(e, { next: 'Nothing was changed. Try again.' }));
    } finally {
      busy.current = false;
      await reload();
      setWriting(null);
    }
  }, [repo, picked, dayStartsAtHour, reload, appUndo.record]); // eslint-disable-line react-hooks/exhaustive-deps

  // The line's Undo is the app's for this change, which says why when it can't, and reads Browse again.
  const undo = useCallback(async () => {
    const change = status?.change;
    if (!change || busy.current) return;
    if (await appUndo.undoThis(change)) setStatus({ text: 'Undone.' });
  }, [status, appUndo.undoThis]); // eslint-disable-line react-hooks/exhaustive-deps

  const sheet = (title: string, options: string[], onPick: (i: number) => void, o: { message?: string; destructive?: number } = {}) => {
    showActionSheet(
      { title, message: o.message, options: [...options, 'Cancel'], cancelButtonIndex: options.length, destructiveButtonIndex: o.destructive },
      (i) => { if (i < options.length) onPick(i); },
    );
  };

  // The seven flags as Review offers them, and Remove flag while any of the cards has one.
  const flag = () => {
    const names = flagNames(flagLabels);
    const flagged = picked.flatMap(cardsOf).some((c) => !c.retired && c.flag);
    sheet('Flag these cards', [...names, ...(flagged ? ['Remove flag'] : [])], (i) => run({ kind: 'flag', flag: i < names.length ? i + 1 : 0 }));
  };

  const changeDeck = async () => {
    try {
      const [decks, params] = await Promise.all([repo.ankiDecks(), repo.listDeckParams()]);
      const names = [...new Set([...decks.map((d) => d.name), ...(await repo.listNotes()).map((n) => n.deck)])]
        .filter((d) => !params.get(d)?.filtered)
        .sort((a, b) => a.localeCompare(b));
      sheet(`Move ${picked.length === 1 ? '1 note' : `${picked.length} notes`} to`, names, (i) => run({ kind: 'deck', deck: names[i] }));
    } catch (e) {
      Alert.alert("Couldn't list your decks", failureText(e, { next: 'Try again.' }));
    }
  };

  const tags = () => sheet('Tags', ['Add tags…', 'Remove tags…'], (i) => {
    const adding = i === 0;
    Alert.prompt(adding ? 'Add tags' : 'Remove tags', 'Type the tags with spaces between them.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: adding ? 'Add' : 'Remove',
        onPress: (text?: string) => {
          const typed = tagsTyped(text ?? '');
          if (typed.length) run(adding ? { kind: 'addTags', tags: typed } : { kind: 'removeTags', tags: typed }, 'tags');
        },
      },
    ], 'plain-text', '', 'default');
  });

  const dueDate = () => setDating((d) => ({ open: true, opened: d.opened + 1 }));

  const forget = () => sheet('Forget these cards?', ['Forget', 'Forget and reset counts'], (i) => run({ kind: 'forget', resetCounts: i === 1 }), {
    message: 'They go back to being new cards, in their old places. Forget and reset counts also sets their review and lapse counts to zero.',
    destructive: 0,
  });

  // Browse's Find and Replace (FindReplace.tsx), on the notes picked.
  const findReplace = () => router.push({ pathname: '/find-replace', params: { scope: keepBrowseScope(picked, scopeLabel(picked.length, true)) } });

  const more = () => {
    haptic.tap();
    const actions: (() => void)[] = [() => run({ kind: 'bury' }), flag, changeDeck, dueDate, () => setRepositioning(true), findReplace, forget];
    const cards = picked.flatMap(cardsOf).filter((c) => !c.retired).length;
    sheet(`${picked.length === 1 ? '1 note' : `${picked.length} notes`}, ${cards === 1 ? '1 card' : `${cards} cards`}`, ['Bury until tomorrow', 'Flag…', 'Change deck…', 'Set due date…', 'Reposition new cards…', 'Find and replace…', 'Forget…'], (i) => actions[i](), { destructive: 6 });
  };

  const suspended = picked.length > 0 && allSuspended(picked.flatMap(cardsOf));
  const barActions: SelectAction[] = [
    suspended
      ? { label: 'Unsuspend', icon: 'play.fill', busy: shown === 'suspend', onPress: () => run({ kind: 'unsuspend' }, 'suspend') }
      : { label: 'Suspend', icon: 'pause.fill', busy: shown === 'suspend', onPress: () => run({ kind: 'suspend' }, 'suspend') },
    { label: 'Tags', icon: 'tag', busy: shown === 'tags', onPress: () => { haptic.tap(); tags(); } },
    { label: 'More', icon: 'ellipsis', busy: shown === 'more', onPress: more },
  ];

  const repositionPanel = repositioning ? (
    <RepositionPanel
      notes={picked.length}
      onCancel={() => setRepositioning(false)}
      onReposition={(o) => { setRepositioning(false); run({ kind: 'reposition', ...o }); }}
    />
  ) : undefined;

  const dueDateSheet = dating.opened ? (
    <DueDateSheet
      key={dating.opened}
      visible={dating.open}
      several={picked.flatMap(cardsOf).filter((c) => !c.retired).length > 1}
      now={new Date()}
      dayStartsAtHour={dayStartsAtHour}
      onSet={(spec) => run({ kind: 'dueDate', spec })}
      onClose={() => setDating((d) => ({ ...d, open: false }))}
    />
  ) : undefined;

  return { selectionChanged, barActions, status: status ? { text: status.text, onUndo: status.change ? undo : undefined } : undefined, repositionPanel, dueDateSheet };
}

/** Anki's Reposition dialog, in the bar's place: where the new cards go, and how. */
function RepositionPanel({ notes, onCancel, onReposition }: {
  notes: number;
  onCancel: () => void;
  onReposition: (o: { start: number; step: number; randomize: boolean; shift: boolean }) => void;
}) {
  const c = useTheme();
  const [start, setStart] = useState('1');
  const [step, setStep] = useState('1');
  const [randomize, setRandomize] = useState(false);
  const [shift, setShift] = useState(false);
  const [problem, setProblem] = useState<string>();
  return (
    <View style={{ gap: space.m }}>
      <Text style={{ ...type.headline, color: c.text }}>{`Reposition the new cards of ${notes === 1 ? '1 note' : `${notes} notes`}`}</Text>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <View style={{ flex: 1 }}><Field label="Start position" value={start} onChangeText={(t) => { setStart(t); setProblem(undefined); }} keyboardType="number-pad" /></View>
        <View style={{ flex: 1 }}><Field label="Step" value={step} onChangeText={(t) => { setStep(t); setProblem(undefined); }} keyboardType="number-pad" /></View>
      </View>
      <Group>
        <SwitchRow first label="Randomize order" value={randomize} onValueChange={setRandomize} />
        <SwitchRow label="Shift positions of existing cards" value={shift} onValueChange={setShift} />
      </Group>
      {problem ? <Text style={{ ...type.subhead, color: c.danger }}>{problem}</Text> : null}
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}><Button label="Cancel" variant="secondary" onPress={onCancel} /></View>
        <View style={{ flex: 1 }}>
          <Button
            label="Reposition"
            onPress={() => {
              const p = repositionProblem(start, step);
              if (p) { setProblem(p); return; }
              onReposition({ start: Number(start), step: Number(step), randomize, shift });
            }}
          />
        </View>
      </View>
    </View>
  );
}
