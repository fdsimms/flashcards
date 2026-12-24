import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { leaveScreen } from '../ui/leaveScreen';
import { ReadBook } from '../ui/reader/ReadBook';
import { READ_PATH } from '../ui/tabPaths';

/** A book in Your books: its chapters, opened one at a time (ReadBook). */
export default function ReadBookRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const bookId = Number(id);
  if (!reader.api || !Number.isInteger(bookId)) return <Redirect href={reader.api ? '/read' : '/read-settings'} />;
  return (
    <OnTable><ReadBook
      api={reader.api}
      bookId={bookId}
      onOpenText={(textId, after) => router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'shelf', textId, order: [textId, ...after] }) } })}
      onRemoved={() => leaveScreen(router, READ_PATH)}
    /></OnTable>
  );
}
