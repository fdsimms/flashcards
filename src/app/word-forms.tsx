import { Redirect, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { wordFormTable, type WordFormTable } from '../tools/wordForms';
import { useApp } from '../ui/AppContext';
import { OnPaper } from '../ui/look';
import { WordFormsSheet } from '../ui/WordFormsSheet';

/** A word's forms around the one a form card asked (`key`), from Show forms: `typed` is the line a wrong answer was. */
export default function WordFormsRoute() {
  const { repo } = useApp();
  const { noteId, language, key, typed } = useLocalSearchParams<{ noteId: string; language: Language; key: string; typed?: string }>();
  // null: nothing to show.
  const [table, setTable] = useState<WordFormTable | null>();
  useEffect(() => {
    let live = true;
    repo.getNote(noteId)
      .then((note) => { if (live) setTable((note && wordFormTable(note, language, key, typed)) ?? null); })
      .catch(() => { if (live) setTable(null); });
    return () => { live = false; };
  }, [repo, noteId, language, key, typed]);
  if (table === null || !(language in LANGUAGES)) return <Redirect href="/" />;
  return <OnPaper><WordFormsSheet language={language} table={table} /></OnPaper>;
}
