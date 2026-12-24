import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { CramThemes } from '../ui/cram/CramThemes';
import { keepThemes } from '../ui/cram/keepThemes';
import { setThemeState } from '../ui/cram/themeStore';
import { OnTable } from '../ui/look';

/**
 * Get ideas for the cram named by `id` (planning step 1, with nothing said): angles on what it's for,
 * written by Read & Listen's server. The checked ones are kept and the words step opens in this screen's place.
 */
export default function CramThemesRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { reader, repo } = useApp();
  if (!reader.api) return <Redirect href="/read-settings" />;
  return (
    <OnTable>
      <CramThemes
        repo={repo}
        api={reader.api}
        cramId={id}
        onOpen={(index) => router.push({ pathname: '/cram-theme', params: { id, index: String(index) } })}
        onUse={async (themes, wordsOf) => {
          await keepThemes(repo, id, themes, wordsOf);
          router.replace({ pathname: '/cram-plan-words', params: { id } });
        }}
        onSkip={() => { setThemeState({ planned: undefined }); router.replace({ pathname: '/cram-plan-words', params: { id } }); }}
      />
    </OnTable>
  );
}
