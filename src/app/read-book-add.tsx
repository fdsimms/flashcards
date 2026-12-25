import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { ReadBookAdd, ReadBookAddSkeleton } from '../ui/reader/ReadBookAdd';
import { shareInbox } from '../ui/shareInbox';

/**
 * Adding a book: from New text's A book, the shelf's Your books, or an EPUB shared to Franki
 * (`shared`, opened by useShareInbox), whose share, and the file with it, goes once this screen is left.
 */
export default function ReadBookAddRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const { shared: sharedId } = useLocalSearchParams<{ shared?: string }>();
  const shared = shareInbox.get(sharedId);
  useEffect(() => () => { if (sharedId) shareInbox.remove(sharedId); }, [sharedId]);
  if (!reader.api) return <Redirect href="/read-settings" />;
  const language = reader.settings?.language;
  const cancel = (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Button accessibilityLabel="Cancel" onPress={() => router.back()}>Cancel</Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
  if (!language) return <OnTable><ReadBookAddSkeleton toolbar={cancel} /></OnTable>;
  return (
    <OnTable><ReadBookAdd
      api={reader.api}
      language={language}
      shared={shared?.kind === 'book' ? shared : undefined}
      onAdded={(id) => router.replace({ pathname: '/read-book', params: { id: String(id) } })}
      toolbar={cancel}
    /></OnTable>
  );
}
