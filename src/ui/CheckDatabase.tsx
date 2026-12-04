import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { reportLines, type DbCheckReport } from '../anki/dbCheck';
import { runDatabaseCheck } from '../anki/dbCheckService';
import type { NoteStore } from '../anki/noteService';
import { failureText } from '../core/failure';
import type { AnkiLink } from '../db/ankiLink';
import { Button, Card, ErrorNote, Help, Screen, SECTION_GAP, Text } from './kit';
import { readable, space, type, useTheme } from './theme';

/**
 * Check Database (Settings, Decks and cards), as Anki's (src/anki/dbCheck.ts): syncs first, so nothing is
 * waiting to be sent, then checks the kept collection and fixes what it finds, and lists what it fixed.
 */
export function CheckDatabase({ repo, sync }: { repo: NoteStore & AnkiLink; sync: (opts?: { afterRunning?: boolean }) => Promise<string | undefined> }) {
  const c = useTheme();
  const [report, setReport] = useState<DbCheckReport>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const run = async () => {
    setBusy(true);
    setError(undefined);
    setReport(undefined);
    try {
      await sync({ afterRunning: true });
      setReport(await runDatabaseCheck(repo));
    } catch (e) {
      setError(failureText(e, { what: "Couldn't check the collection.", next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const lines = report ? reportLines(report) : [];
  return (
    <Screen title="Check Database" largeTitle={false} footer={<Button label={report ? 'Check again' : 'Check Database'} onPress={() => void run()} busy={busy} variant={report ? 'secondary' : undefined} />}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        <Help>Checks the Anki collection for problems and fixes them, as Check Database in Anki does. Franki syncs first. Some fixes can only reach your other devices by replacing their collection, so if one is needed, the next sync asks which collection to keep.</Help>
        {error ? <ErrorNote message={error} onRetry={() => void run()} /> : null}
        {report ? (
          <Card>
            {lines.length
              ? lines.map((line) => <Text key={line} style={{ ...type.body, color: c.text }}>{line}</Text>)
              : <Text style={{ ...type.body, color: c.text }}>No problems found.</Text>}
            {report.schemaChanged ? <Help>One of these fixes needs a full sync. The next sync asks whether to upload this iPhone's collection or download the server's. Upload it, so your other devices get the fixes.</Help> : null}
          </Card>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
