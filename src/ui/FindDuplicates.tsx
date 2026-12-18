import React, { useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { showActionSheet } from './actionSheet';
import { runBulkActionRecorded } from '../anki/browseActionService';
import { fieldNames } from '../anki/duplicates';
import type { NoteStore } from '../anki/noteService';
import { duplicatesIn } from '../anki/upkeepService';
import { failureText } from '../core/failure';
import { notePreview } from '../core/noteEditing';
import type { Note } from '../core/types';
import type { NoteEditorResult, NoteEditorTarget } from './AppContext';
import { haptic } from './haptics';
import { HoldStrip } from './HoldUndo';
import { Button, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP } from './kit';
import { readable, space } from './theme';
import type { UndoState } from './useUndo';

/**
 * Browse's Find Duplicates (`findDuplicates`, as Anki's find_dupes): the notes Browse showed whose chosen
 * field another of them has too, each value with its notes. A group opens to list its notes, each opening in
 * the editor; Tag duplicates tags them all `duplicate`, as Anki's button does, joined to Undo.
 */
export function FindDuplicates({ repo, undo, noteIds, label, onEditNote }: {
  repo: NoteStore; undo: UndoState; noteIds: string[]; label: string;
  onEditNote: (target: NoteEditorTarget, onClose: (result?: NoteEditorResult) => void) => void;
}) {
  const [fields, setFields] = useState<string[]>();
  const [field, setField] = useState<string>();
  const [groups, setGroups] = useState<{ value: string; notes: Note[] }[]>();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([repo.listNotes(), repo.listNoteTypes()]).then(([notes, types]) => {
      const picked = new Set(noteIds);
      const models = new Set(notes.filter((n) => picked.has(n.id)).map((n) => n.model));
      const names = fieldNames([...types.values()].filter((t) => models.has(t.name)));
      // The first field of the first note type, as Anki's dialog starts.
      const first = [...types.values()].find((t) => models.has(t.name))?.fields[0];
      setFields(names);
      setField((f) => f ?? first ?? names[0]);
    }, (e) => setError(failureText(e, { what: "Couldn't read the notes.", next: 'Try again.' })));
  }, [repo, noteIds]);

  const find = async () => {
    if (!field) return;
    try {
      setGroups(await duplicatesIn(repo, noteIds, field));
    } catch (e) {
      setError(failureText(e, { what: "Couldn't look for duplicates.", next: 'Try again.' }));
    }
  };
  useEffect(() => { void find(); }, [field]); // eslint-disable-line react-hooks/exhaustive-deps

  const chooseField = () => {
    if (!fields) return;
    haptic.tap();
    showActionSheet({ title: 'Look for duplicates in', options: [...fields, 'Cancel'], cancelButtonIndex: fields.length }, (i) => {
      if (i < fields.length) { setOpen(null); setField(fields[i]); }
    });
  };

  const tagThem = async () => {
    if (!groups?.length) return;
    setBusy(true);
    try {
      const ids = groups.flatMap((g) => g.notes.map((n) => n.id));
      const { change } = await runBulkActionRecorded(repo, ids, { kind: 'addTags', tags: ['duplicate'] }, { now: new Date(), dayStartsAtHour: (await repo.collectionSettings()).dayStartsAtHour });
      // The strip says what was tagged, with Undo.
      undo.record(change, { strip: true });
    } catch (e) {
      Alert.alert("Couldn't tag the duplicates", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const count = groups?.length ?? 0;
  return (
    <Screen title="Find Duplicates" floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined} footer={count ? <Button label="Tag duplicates" variant="secondary" onPress={() => void tagThem()} busy={busy} /> : undefined}>
      {!fields || !groups ? <Loading error={error} onRetry={() => { setError(null); void find(); }} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
          <Help>{`Among ${label}. Notes count as duplicates when the field's text is the same, formatting aside; an empty field never does.`}</Help>
          <Group><NavRow first label="Field" detail={field} onPress={chooseField} /></Group>
          <Section title={count ? `${count} ${count === 1 ? 'value' : 'values'} on more than one note` : undefined}>
            {count ? (
              <Group>
                {groups.flatMap((g, i) => [
                  <NavRow key={g.value} first={i === 0} label={g.value} detail={`${g.notes.length} notes`} onPress={() => setOpen((o) => (o === g.value ? null : g.value))} />,
                  ...(open === g.value ? g.notes.map((n) => {
                    const p = notePreview(n);
                    return <NavRow key={n.id} indent={1} label={p.front || p.back} detail={p.back ? `${p.back}\n${n.deck}` : n.deck} onPress={() => onEditNote({ noteId: n.id }, () => void find())} />;
                  }) : []),
                ])}
              </Group>
            ) : <Help>{`No two of these notes have the same ${field}.`}</Help>}
          </Section>
        </ScrollView>
      )}
    </Screen>
  );
}
