import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { CramLineEdit } from '../ui/cram/CramLineEdit';
import { OnTable } from '../ui/look';

/** Editing line `index` of what you'll say in the cram `id`'s talking point `title` (its page's ⋯ menu). */
export default function CramLineRoute() {
  const router = useRouter();
  const { id, title, index } = useLocalSearchParams<{ id: string; title: string; index?: string }>();
  const { reader, repo } = useApp();
  if (!reader.api) return <Redirect href="/read-settings" />;
  return <OnTable><CramLineEdit repo={repo} api={reader.api} id={id} title={title} index={Number(index) || 0} onDone={() => router.back()} /></OnTable>;
}
