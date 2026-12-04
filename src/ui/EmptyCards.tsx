import { router } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { deleteEmptyCardsRecorded, loadEmptyCards, type NoteWithEmptyCards } from '../anki/emptyCards';
import type { NoteStore } from '../anki/noteService';
import { failureText } from '../core/failure';
import { notePreview } from '../core/noteEditing';
import { Button, Card, Help, Loading, Screen, SECTION_GAP, Text } from './kit';
import { readable, space, type, useTheme } from './theme';
import type { UndoState } from './useUndo';

/** How many notes the list draws; the rest are counted. */
const SHOWN = 50;

/**
 * Empty Cards (Settings, Decks and cards), as Anki's (src/anki/emptyCards.ts): the cards whose template
 * shows nothing for their note now, listed by note, and deleted with one tap, joined to Undo. A note whose
 * every card is empty keeps its first, as Anki does with "Keep notes with no valid cards".
 */
export function EmptyCards({ repo, undo }: { repo: NoteStore; undo: UndoState }) {
  const c = useTheme();
  const [found, setFound] = useState<NoteWithEmptyCards[]>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setFound(await loadEmptyCards(repo));
    } catch (e) {
      setError(failureText(e, { what: "Couldn't look for empty cards.", next: 'Try again.' }));
    }
  }, [repo]);
  useEffect(() => { void load(); }, [load]);

  const count = found?.reduce((n, f) => n + f.empty.length, 0) ?? 0;
  const label = `Delete ${count.toLocaleString('en-US')} empty ${count === 1 ? 'card' : 'cards'}`;

  const remove = async () => {
    if (!found) return;
    setBusy(true);
    try {
      const { change } = await deleteEmptyCardsRecorded(repo, found);
      undo.record(change);
      router.back();
    } catch (e) {
      Alert.alert("Couldn't delete the empty cards", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="Empty Cards" largeTitle={false} footer={count ? <Button label={label} variant="destructive" onPress={() => void remove()} busy={busy} /> : undefined}>
      {!found ? <Loading error={error} onRetry={() => void load()} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
          <Help>
            {found.length
              ? 'Cards whose front would show nothing now, such as a reverse card after its Back was cleared or a cloze that was taken out. Deleting them keeps the notes and their review history, and the other devices delete them at their next sync.'
              : 'No card is empty.'}
          </Help>
          {found.slice(0, SHOWN).map((f) => (
            <Card key={f.note.id}>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{notePreview(f.note).front || notePreview(f.note).back || f.note.model}</Text>
              {f.names.length ? <Text style={{ ...type.body, color: c.text }}>{f.names.join(', ')}</Text> : null}
              {f.allEmpty ? <Help>{f.names.length ? 'All of this note\'s cards are empty, so Franki keeps the first one. Edit the note to fill it in.' : 'This note\'s only card is empty, so Franki keeps it. Edit the note to fill it in.'}</Help> : null}
            </Card>
          ))}
          {found.length > SHOWN ? <Help>{`And ${(found.length - SHOWN).toLocaleString('en-US')} more notes.`}</Help> : null}
        </ScrollView>
      )}
    </Screen>
  );
}
