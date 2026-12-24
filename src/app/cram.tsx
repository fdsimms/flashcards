import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useRef } from 'react';
import { useApp } from '../ui/AppContext';
import { CramPage } from '../ui/cram/CramPage';
import { OnTable } from '../ui/look';
import { useReadWithWords } from '../ui/useReadWithWords';

/** A cram's page, by its `id`. Read a text writes one with the cram's words and opens it, as Review's does (useReadWithWords). */
export default function CramRoute() {
  const { repo, reader } = useApp();
  const readWithWords = useReadWithWords();
  const { id } = useLocalSearchParams<{ id: string }>();
  // Read a text waits on a sync and the server: once this page is out of sight (Back, or another tab), the reader doesn't open.
  const here = useRef(false);
  useFocusEffect(useCallback(() => { here.current = true; return () => { here.current = false; }; }, []));
  return (
    <OnTable>
      <CramPage
        repo={repo}
        id={id}
        readerApi={reader.api}
        onRead={(language, words, own) => { readWithWords(language, words, () => here.current, own); }}
      />
    </OnTable>
  );
}
