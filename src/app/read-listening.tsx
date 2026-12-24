import { useRouter } from 'expo-router';
import React from 'react';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { ReadListening } from '../ui/reader/ReadListening';

/** Read & Listen's voices, listening and reading options, once it's turned on. */
export default function ReadListeningRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const { setting } = useLocalSearchParams<{ setting?: string }>();
  if (!reader.api) return <Redirect href="/read-settings" />;
  return (
    <OnTable>
      <ReadListening
        voices={reader.settings?.voices}
        setting={setting}
        onVoices={(language) => router.push({ pathname: '/read-voices', params: { language } })}
      />
    </OnTable>
  );
}
