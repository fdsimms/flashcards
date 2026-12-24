import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { Reader, type ReaderSource } from '../ui/reader/Reader';
import { useMiningFor } from '../ui/useMiningFor';
import { useReaderPlayerHost } from '../ui/useReaderPlayer';
import { useWordAudio } from '../ui/useWordAudio';
import { leaveScreen } from '../ui/leaveScreen';
import { READ_PATH } from '../ui/tabPaths';

/**
 * The reader. Its `source` parameter is a shelf text, a topic to write a text for, or a past text,
 * as JSON. Next replaces it with the next shelf text, in place, so Back still returns to the shelf.
 * A selected phrase's Add to deck opens the note editor, as Marked words' does (read-words.tsx).
 */
export default function ReaderRoute() {
  const router = useRouter();
  const { reader, repo } = useApp();
  const miningFor = useMiningFor();
  const playWord = useWordAudio(repo);
  const playerHost = useReaderPlayerHost();
  const readerApi = reader.api;
  const { source: raw } = useLocalSearchParams<{ source: string }>();
  const source = useMemo<ReaderSource | null>(() => {
    try { return JSON.parse(raw) as ReaderSource; } catch { return null; }
  }, [raw]);
  if (!readerApi || !source) return <Redirect href={readerApi ? '/read' : '/read-settings'} />;
  return (
    <OnTable>
      <Reader
        api={readerApi}
        playerHost={playerHost}
        source={source}
        settings={reader.settings}
        onSettings={reader.setSettings}
        onPlayWord={playWord}
        onNext={(next) => router.setParams({ source: JSON.stringify(next) })}
        onDone={() => leaveScreen(router, READ_PATH)}
        onOpenGrammar={(id) => router.push({ pathname: '/read-grammar-point', params: { id } })}
        miningFor={miningFor}
      />
    </OnTable>
  );
}
