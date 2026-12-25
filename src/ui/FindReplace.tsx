import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, ScrollView, View } from 'react-native';
import { showActionSheet } from './actionSheet';
import { fieldNames } from '../anki/duplicates';
import type { NoteStore } from '../anki/noteService';
import { applyFindReplaceRecorded, previewFindReplace, type FindPreview, type FindTarget } from '../anki/upkeepService';
import { failureText } from '../core/failure';
import { findProblem } from '../core/findReplace';
import { notePreview } from '../core/noteEditing';
import { haptic } from './haptics';
import { Button, Card, Field, Group, Help, NavRow, Screen, SECTION_GAP, SwitchRow, Text } from './kit';
import { SHEET_PAD } from './TableSheet';
import { readable, space, type, useTheme } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';
import type { UndoState } from './useUndo';

/** How many of a preview's notes are drawn; the rest are counted, never left out silently. */
const SHOWN = 50;

/**
 * Browse's Find and Replace (src/anki/upkeepService.ts): what to find and what to put instead, in every
 * field, one field or the tags, with Match case and Regular expression, on the notes Browse showed or
 * picked (`noteIds`). Preview shows every change first; Replace makes them, joined to Undo.
 */
export function FindReplace({ repo, undo, noteIds, label }: { repo: NoteStore; undo: UndoState; noteIds: string[]; label: string }) {
  const c = useTheme();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');
  const [target, setTarget] = useState<FindTarget>({ kind: 'fields' });
  const [matchCase, setMatchCase] = useState(false);
  const [regex, setRegex] = useState(false);
  const [fields, setFields] = useState<string[]>([]);
  const [preview, setPreview] = useState<FindPreview>();
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([repo.listNotes(), repo.listNoteTypes()]).then(([notes, types]) => {
      const picked = new Set(noteIds);
      const models = new Set(notes.filter((n) => picked.has(n.id)).map((n) => n.model));
      setFields(fieldNames([...types.values()].filter((t) => models.has(t.name))));
    }, () => setFields([]));
  }, [repo, noteIds]);

  const o = useMemo(() => ({ find, replace, regex, matchCase }), [find, replace, regex, matchCase]);
  const where = target.kind === 'tags' ? 'Tags' : target.field ?? 'All fields';
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPreview(undefined); setProblem(undefined); };

  const chooseWhere = () => {
    haptic.tap();
    const options = ['All fields', ...fields, 'Tags'];
    showActionSheet({ title: 'Find and replace in', options: [...options, 'Cancel'], cancelButtonIndex: options.length }, (i) => {
      if (i >= options.length) return;
      edit(setTarget)(i === 0 ? { kind: 'fields' } : i === options.length - 1 ? { kind: 'tags' } : { kind: 'fields', field: options[i] });
    });
  };

  const runPreview = async () => {
    const wrong = findProblem(o, target.kind === 'tags');
    if (wrong) { setProblem(wrong); return; }
    setBusy(true);
    try {
      setPreview(await previewFindReplace(repo, noteIds, o, target));
    } catch (e) {
      Alert.alert("Couldn't preview the changes", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const runReplace = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      const { result, change } = await applyFindReplaceRecorded(repo, noteIds, o, target);
      undo.record(change, { strip: true });
      if (result.refused.length) {
        Alert.alert(
          `Changed ${result.changed.toLocaleString('en-US')} of ${preview.notes.length.toLocaleString('en-US')} notes`,
          `${result.refused.length === 1 ? 'One was' : `${result.refused.length} were`} left as ${result.refused.length === 1 ? 'it was' : 'they were'}: ${result.refused[0].reason}`,
          [{ text: 'OK', onPress: () => router.back() }],
        );
      } else {
        router.back();
      }
    } catch (e) {
      Alert.alert("Couldn't make the changes", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const n = preview?.notes.length ?? 0;
  return (
    <Screen
      title={preview ? `${n.toLocaleString('en-US')} ${n === 1 ? 'note changes' : 'notes change'}` : 'Find and replace'}
      largeTitle={false}
      footer={preview
        ? (n ? <Button label={`Replace in ${n.toLocaleString('en-US')} ${n === 1 ? 'note' : 'notes'}`} onPress={() => void runReplace()} busy={busy} /> : <Button label="Back" variant="secondary" onPress={() => setPreview(undefined)} />)
        : <Button label="Preview" onPress={() => void runPreview()} busy={busy} disabled={!find} />}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingTop: space.l, paddingBottom: space.l + bottomPadding, gap: SECTION_GAP }} keyboardShouldPersistTaps="handled" {...scrollProps}>
        {!preview ? (
          <>
            <Help>{`In ${label}.`}</Help>
            <View style={{ gap: space.m }}>
              <Field label="Find" value={find} onChangeText={edit(setFind)} autoFocus={!find} autoCapitalize="none" autoCorrect={false} error={!!problem} />
              {problem ? <Text style={{ ...type.subhead, color: c.danger }}>{problem}</Text> : null}
              <Field label="Replace with" value={replace} onChangeText={edit(setReplace)} autoCapitalize="none" autoCorrect={false} />
            </View>
            <Group>
              <NavRow first label="In" detail={where} onPress={chooseWhere} />
              <SwitchRow label="Match case" value={matchCase} onValueChange={edit(setMatchCase)} />
              <SwitchRow label="Regular expression" hint={regex ? 'e.g. (\\w+)s with $1 for each group, as in Anki' : undefined} value={regex} onValueChange={edit(setRegex)} />
            </Group>
          </>
        ) : (
          <>
            <Help>{n ? `Nothing changes until you tap Replace. ${preview.matched > n ? `${preview.matched - n} more matched without changing.` : ''}` : 'Nothing matched, so nothing would change.'}</Help>
            {preview.notes.slice(0, SHOWN).map(({ note, fields: changes, tags }) => (
              <Card key={note.id}>
                <Text style={{ ...type.subhead, color: c.textSecondary }}>{notePreview(note).front || notePreview(note).back}</Text>
                {changes?.map((ch) => (
                  <View key={ch.field} style={{ gap: space.xs }}>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>{ch.field}</Text>
                    <Text style={{ ...type.body, color: c.textSecondary, textDecorationLine: 'line-through' }}>{ch.before}</Text>
                    <Text style={{ ...type.body, color: c.text }}>{ch.after}</Text>
                  </View>
                ))}
                {tags ? (
                  <>
                    <Text style={{ ...type.body, color: c.textSecondary, textDecorationLine: 'line-through' }}>{tags.before.join(' ')}</Text>
                    <Text style={{ ...type.body, color: c.text }}>{tags.after.join(' ') || 'No tags'}</Text>
                  </>
                ) : null}
              </Card>
            ))}
            {n > SHOWN ? <Help>{`And ${(n - SHOWN).toLocaleString('en-US')} more notes.`}</Help> : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
