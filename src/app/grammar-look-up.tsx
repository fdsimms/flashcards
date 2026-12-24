import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { grammarBook } from '../tools/grammarBook/book';
import { BookLookUp } from '../ui/grammarBook/BookLookUp';
import { OnTable } from '../ui/look';

/** Looking something up in the grammar book of `language`, opened on `text` where something is already typed. */
export default function GrammarLookUpRoute() {
  const { language, text } = useLocalSearchParams<{ language: string; text?: string }>();
  if (!grammarBook(language as Language)) return <Redirect href="/" />;
  return <OnTable><BookLookUp language={language as Language} initial={text} /></OnTable>;
}
