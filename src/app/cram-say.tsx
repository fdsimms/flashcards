import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { CramSay } from '../ui/cram/CramSay';
import { setThemeState } from '../ui/cram/themeStore';
import { OnTable } from '../ui/look';

/**
 * Planning the cram named by `id`, step 1: what you want to talk about, written into a talking point
 * (opened over its page once it's made, and by Plan more). Nothing typed opens the ideas; a talking point
 * kept, or Skip, goes on to the words step, each in this screen's place, so Back returns to the page.
 */
export default function CramSayRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reader, repo } = useApp();
  const api = reader.api;
  if (!api) return <Redirect href="/read-settings" />;
  const words = () => router.replace({ pathname: '/cram-plan-words', params: { id } });
  return (
    <OnTable>
      <CramSay
        repo={repo}
        api={api}
        cramId={id}
        onIdeas={() => { setThemeState({ suggested: undefined }); router.replace({ pathname: '/cram-themes', params: { id, plan: '1' } }); }}
        onNext={words}
        onSkip={() => { setThemeState({ planned: undefined }); words(); }}
      />
    </OnTable>
  );
}
