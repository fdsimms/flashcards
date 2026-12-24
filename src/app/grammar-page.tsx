import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { BookPageScreen } from '../ui/grammarBook/BookPageScreen';
import { OnTable } from '../ui/look';

/** A page of the grammar book's own, named by the `id` parameter (docs/grammar.md, "The grammar book"). A grammar point's page is `read-grammar-point`. */
export default function GrammarPageRoute() {
  const { reader } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OnTable><BookPageScreen key={id} id={id} api={reader.api} /></OnTable>;
}
