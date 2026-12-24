import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../ui/AppContext';
import { Browse } from '../ui/Browse';
import { OnTable } from '../ui/look';

/** The whole collection, or one deck and its subdecks when opened with a `deck` parameter (Review's "Browse cards"), searched for `search` when given (the Tags page). */
export default function BrowseRoute() {
  const { repo, openNoteEditor, undo } = useApp();
  const { deck, search } = useLocalSearchParams<{ deck?: string; search?: string }>();
  const router = useRouter();
  return <OnTable><Browse repo={repo} undo={undo} onEditNote={openNoteEditor} onCardInfo={(card) => router.push({ pathname: '/card-info', params: { card } })} initialDeck={deck || null} initialQuery={search} /></OnTable>;
}
