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
import { Button, EmptyState, Group, Help, Loading, Screen, Section, SECTION_GAP, Text, ValueRow } from './kit';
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

  /** Each name its own row, the first `SHOWN` of them; the rest are counted. */
  const rows = (list: { name: string; value?: string }[]) => (
    <Group accessibilityRole="list">
      {list.slice(0, SHOWN).map((f, i) => (
        <ValueRow key={f.name} first={i === 0} label={f.name}>
          {f.value ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{f.value}</Text> : null}
        </ValueRow>
      ))}
      {list.length > SHOWN ? <ValueRow label={`and ${(list.length - SHOWN).toLocaleString('en-US')} more`} /> : null}
    </Group>
  );

  return (
    <Screen title="Check media" floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}>
      {!result ? <Loading error={error} onRetry={() => void check()} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
          <Help>Compares the images and sounds on this iPhone with every note, as Anki's Check Media does. Franki syncs first, so files from your other devices are here.</Help>
          {!result.unused.length && !result.missing.length ? (
            <EmptyState icon="checkmark.circle" title="No problems found" body="Every file is used by a note, and every file a note uses is on this iPhone." />
          ) : null}
          {result.unused.length ? (
            <Section title={`Unused files (${result.unused.length.toLocaleString('en-US')})`} footer={<Help>No note uses these. Files starting with _ are left alone, as Anki leaves them.</Help>}>
              {rows(result.unused.map((name) => ({ name })))}
              <Button label={`Delete ${result.unused.length} unused ${result.unused.length === 1 ? 'file' : 'files'}`} variant="destructive" onPress={deleteUnused} busy={busy} />
            </Section>
          ) : null}
          {result.missing.length ? (
            <Section title={`Missing files (${result.missing.length.toLocaleString('en-US')})`} footer={<Help>Notes use these, but they aren't on this iPhone. One added on another device that hasn't synced its media yet shows here too.</Help>}>
              {rows(result.missing.map((m) => ({ name: m.name, value: m.noteIds.length === 1 ? '1 note' : `${m.noteIds.length} notes` })))}
              <Button label="Tag their notes missing-media" variant="secondary" onPress={() => void tagMissing()} busy={busy} />
            </Section>
          ) : null}
        </ScrollView>
      )}
    </Screen>
  );
}
