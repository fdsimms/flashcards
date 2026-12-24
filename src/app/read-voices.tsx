import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import type { Language } from '../reader/api';
import { castFor } from '../reader/storyCast';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { ReadVoices } from '../ui/reader/ReadVoices';
import { leaveScreen } from '../ui/leaveScreen';
import { DECKS_PATH } from '../ui/tabPaths';

/** One language's voices in Read & Listen (`language`: its code, th, es, de...). */
export default function ReadVoicesRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const { language } = useLocalSearchParams<{ language: Language }>();
  // Read & Listen was turned off (or its passphrase changed): back to its settings.
  useEffect(() => { if (!reader.api) leaveScreen(router, DECKS_PATH); }, [reader.api, router]);
  if (!reader.api) return null;
  return (
    <OnTable>
      <ReadVoices
        api={reader.api}
        language={language}
        voices={reader.settings?.voices?.[language]}
        onSettings={reader.setSettings}
        onPick={(slot) => router.push({ pathname: '/read-voice', params: { language, slot } })}
        onCast={castFor(reader.settings, language) ? () => router.push({ pathname: '/read-cast', params: { language } }) : undefined}
      />
    </OnTable>
  );
}
