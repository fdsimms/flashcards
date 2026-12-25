import { router, Stack, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { showActionSheet } from './actionSheet';
import type { NoteStore } from '../anki/noteService';
import { clearUnusedTagsRecorded, deleteTagRecorded, loadTags, renameTagRecorded } from '../anki/upkeepService';
import { failureText } from '../core/failure';
import { renameProblem } from '../core/tagMatcher';
import { Ghost } from './Ghost';
import { GhostRows } from './Skeleton';
import { haptic } from './haptics';
import { Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP } from './kit';
import { SheetScroll } from './SheetScroll';
import type { UndoState } from './useUndo';

/**
 * Browse's Tags page (src/anki/upkeepService.ts): every tag in use with how many notes have it. A tag
 * opens Browse searched for it, or is renamed (its subtags with it) or deleted (taken off its notes, which
 * the alert counts first), as Anki does; the menu's Clear unused tags drops the ones no note has. Each joins Undo.
 */
export function Tags({ repo, undo }: { repo: NoteStore; undo: UndoState }) {
  const [view, setView] = useState<{ counts: { tag: string; notes: number }[]; unused: string[] }>();
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setError(null);
    loadTags(repo).then(setView, (e) => setError(failureText(e, { what: "Couldn't read your tags.", next: 'Try again.' })));
  }, [repo]);
  useFocusEffect(load);

  const run = async (failed: string, action: () => Promise<{ change?: Parameters<UndoState['record']>[0] }>) => {
    try {
      const { change } = await action();
      undo.record(change);
      load();
    } catch (e) {
      Alert.alert(failed, failureText(e, { next: 'Try again.' }));
    }
  };

  const rename = (tag: string) => Alert.prompt('Rename tag', `Its subtags (${tag}::…) are renamed with it.`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Rename',
      isPreferred: true,
      onPress: (name?: string) => {
        const problem = renameProblem(name ?? '');
        if (problem) { Alert.alert("Couldn't rename the tag", problem); return; }
        void run("Couldn't rename the tag", () => renameTagRecorded(repo, tag, name!));
      },
    },
  ], 'plain-text', tag);

  const remove = (tag: string, notes: number) => Alert.alert(`Delete "${tag}"?`, `It's taken off ${notes === 1 ? '1 note' : `${notes.toLocaleString('en-US')} notes`}, with its subtags. The notes stay.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: () => void run("Couldn't delete the tag", () => deleteTagRecorded(repo, tag)) },
  ]);

  const open = (tag: string, notes: number) => {
    haptic.tap();
    showActionSheet({ title: tag, options: ['Browse notes', 'Rename…', 'Delete…', 'Cancel'], cancelButtonIndex: 3, destructiveButtonIndex: 2 }, (i) => {
      if (i === 0) router.push({ pathname: '/browse', params: { search: `tag:"${tag}"` } });
      if (i === 1) rename(tag);
      if (i === 2) remove(tag, notes);
    });
  };

  const clearUnused = () => {
    const n = view?.unused.length ?? 0;
    if (!n) return;
    Alert.alert(`Clear ${n} unused ${n === 1 ? 'tag' : 'tags'}?`, `${view!.unused.slice(0, 10).join(', ')}${n > 10 ? ` and ${n - 10} more` : ''}. No note has ${n === 1 ? 'it' : 'them'}.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Clear', onPress: () => void run("Couldn't clear the unused tags", () => clearUnusedTagsRecorded(repo)) },
    ]);
  };

  return (
    <Screen
      title="Tags"
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="Tag actions">
            <Stack.Toolbar.MenuAction icon="trash" disabled={!view?.unused.length} subtitle={view && !view.unused.length ? 'Every tag is on a note' : undefined} onPress={clearUnused}>Clear unused tags</Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      )}
    >
      {!view && error ? <Loading error={error} onRetry={load} /> : (
        <SheetScroll gap={SECTION_GAP}>
          <Section footer={<Help>Tap a tag to browse its notes, rename it or delete it. Subtags (a::b) go with their tag.</Help>}>
            {!view ? <Ghost><GhostRows count={12} row={() => ({ detail: '120' })} /></Ghost> : view.counts.length ? (
              <Group>
                {view.counts.map((t, i) => <NavRow key={t.tag} first={i === 0} label={t.tag} detail={t.notes.toLocaleString('en-US')} onPress={() => open(t.tag, t.notes)} />)}
              </Group>
            ) : <Help>No note has a tag yet.</Help>}
          </Section>
        </SheetScroll>
      )}
    </Screen>
  );
}
