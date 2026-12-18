import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { runBulkActionRecorded } from '../anki/browseActionService';
import type { MediaCheck } from '../anki/mediaCheck';
import { deleteUnusedMedia, runMediaCheck } from '../anki/mediaCheckService';
import { failureText } from '../core/failure';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { listMedia, removeMedia } from '../media/mediaFiles';
import { HoldStrip } from './HoldUndo';
import { Button, Card, Help, Loading, Screen, Section, SECTION_GAP, Text } from './kit';
import { readable, space, type, useTheme } from './theme';
import type { UndoState } from './useUndo';

/** How many names a list draws; the rest are counted. */
const SHOWN = 40;

/**
 * Check Media (Settings, Decks and cards), as Anki's (src/anki/mediaCheck.ts): the files in the phone's
 * media folder no note uses, which can be deleted here and on the other devices at the next sync, and the
 * files notes use that aren't here, whose notes can be tagged `missing-media`, as Anki's Tag Missing does.
 */
export function CheckMedia({ repo, undo, sync }: { repo: Repo & AnkiLink; undo: UndoState; sync: (opts?: { afterRunning?: boolean }) => Promise<string | undefined> }) {
  const c = useTheme();
  const [result, setResult] = useState<MediaCheck>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    setError(null);
    setResult(undefined);
    try {
      // After a sync, so a file another device added is here rather than counted missing.
      await sync({ afterRunning: true });
      setResult(await runMediaCheck(repo, listMedia().map((f) => ({ name: f.name, size: f.size ?? 0 }))));
    } catch (e) {
      setError(failureText(e, { what: "Couldn't check the media.", next: 'Try again.' }));
    }
  }, [repo, sync]);
  useEffect(() => { void check(); }, [check]);

  const deleteUnused = () => {
    if (!result) return;
    const n = result.unused.length;
    Alert.alert(`Delete ${n} unused ${n === 1 ? 'file' : 'files'}?`, "They're deleted from this iPhone, and from your other devices after they sync. This can't be undone.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: async () => {
          setBusy(true);
          try {
            await deleteUnusedMedia(result.unused, { remove: removeMedia }, repo.mediaSyncState());
            await sync({ afterRunning: true });
            await check();
          } catch (e) {
            Alert.alert("Couldn't delete the files", failureText(e, { next: 'Try again.' }));
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  const tagMissing = async () => {
    if (!result) return;
    setBusy(true);
    try {
      const ids = [...new Set(result.missing.flatMap((m) => m.noteIds))];
      const { change } = await runBulkActionRecorded(repo, ids, { kind: 'addTags', tags: ['missing-media'] }, { now: new Date(), dayStartsAtHour: (await repo.collectionSettings()).dayStartsAtHour });
      // The strip says what was tagged, with Undo.
      undo.record(change, { strip: true });
    } catch (e) {
      Alert.alert("Couldn't tag the notes", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const names = (list: string[]) => `${list.slice(0, SHOWN).join('\n')}${list.length > SHOWN ? `\nand ${(list.length - SHOWN).toLocaleString('en-US')} more` : ''}`;

  return (
    <Screen title="Check media" floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}>
      {!result ? <Loading error={error} onRetry={() => void check()} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
          <Help>The phone's images and sounds against every note, as Anki's Check Media compares them. Franki syncs first, so files from your other devices are here.</Help>
          <Section title={`Unused files: ${result.unused.length}`} footer={<Help>No note uses these. Files starting with _ are left alone, as Anki leaves them.</Help>}>
            {result.unused.length ? (
              <Card>
                <Text style={{ ...type.body, color: c.text }}>{names(result.unused)}</Text>
                <Button label={`Delete ${result.unused.length} unused ${result.unused.length === 1 ? 'file' : 'files'}`} variant="destructive" onPress={deleteUnused} busy={busy} />
              </Card>
            ) : <Help>None.</Help>}
          </Section>
          <Section title={`Missing files: ${result.missing.length}`} footer={<Help>Notes use these, but they aren't on this iPhone. One added on another device that hasn't synced its media yet shows here too.</Help>}>
            {result.missing.length ? (
              <Card>
                <Text style={{ ...type.body, color: c.text }}>{names(result.missing.map((m) => `${m.name} (${m.noteIds.length === 1 ? '1 note' : `${m.noteIds.length} notes`})`))}</Text>
                <Button label="Tag their notes missing-media" variant="secondary" onPress={() => void tagMissing()} busy={busy} />
              </Card>
            ) : <Help>None.</Help>}
          </Section>
        </ScrollView>
      )}
    </Screen>
  );
}
