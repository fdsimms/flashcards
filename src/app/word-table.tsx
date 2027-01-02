import { Redirect, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { paradigm, type Paradigm } from '../tools/paradigm';
import { useApp } from '../ui/AppContext';
import { OnPaper } from '../ui/look';
import { WordTableSheet } from '../ui/WordTableSheet';

/** A word's whole conjugation or declension table, from the row in its card's Grammar box. */
export default function WordTableRoute() {
  const { repo } = useApp();
  const { noteId, language } = useLocalSearchParams<{ noteId: string; language: Language }>();
  const [table, setTable] = useState<Paradigm | null>();
  useEffect(() => {
    let live = true;
    repo.getNote(noteId)
      .then((note) => { if (live) setTable((note && paradigm(note, language)) ?? null); })
      .catch(() => { if (live) setTable(null); });
    return () => { live = false; };
  }, [repo, noteId, language]);
  if (!(language in LANGUAGES)) return <Redirect href="/" />;
  return <OnPaper><WordTableSheet language={language} table={table} /></OnPaper>;
}
