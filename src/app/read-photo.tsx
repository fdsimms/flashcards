import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { useApp } from '../ui/AppContext';
import { Loading, Screen } from '../ui/kit';
import { OnTable } from '../ui/look';
import { ReadPhoto } from '../ui/reader/ReadPhoto';
import { shareInbox } from '../ui/shareInbox';
import { useMiningFor } from '../ui/useMiningFor';
import { useWordAudio } from '../ui/useWordAudio';

/**
 * Read a photo: from New text's A photo, or a photo shared to Franki (`shared`, opened by
 * useShareInbox). A shared photo's share, and with it the photo, goes once this screen is left.
 */
export default function ReadPhotoRoute() {
  const router = useRouter();
  const { reader, repo } = useApp();
  const miningFor = useMiningFor();
  const playWord = useWordAudio(repo);
  const { shared: sharedId } = useLocalSearchParams<{ shared?: string }>();
  const shared = shareInbox.get(sharedId);
  useEffect(() => () => { if (sharedId) shareInbox.remove(sharedId); }, [sharedId]);
  if (!reader.api) return <Redirect href="/read-settings" />;
  const language = reader.settings?.language;
  if (!language) return <OnTable><Screen title="A photo" largeTitle={false}><Loading /></Screen></OnTable>;
  return (
    <OnTable><ReadPhoto
      api={reader.api}
      language={language}
      shared={shared?.kind === 'photo' ? shared : undefined}
      onPlayWord={playWord}
      miningFor={miningFor}
      onKeep={(text, title, lang) => router.push({ pathname: '/read-write', params: { kind: 'own', text, title, language: lang } })}
      toolbar={undefined}
    /></OnTable>
  );
}
