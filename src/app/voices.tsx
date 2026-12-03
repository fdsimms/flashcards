import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { Voices } from '../ui/Voices';

/** Settings > Voices: each language's text-to-speech voice and speed. */
export default function VoicesRoute() {
  const router = useRouter();
  const { repo } = useApp();
  const { setting } = useLocalSearchParams<{ setting?: string }>();
  return <Voices repo={repo} setting={setting} onLanguage={(lang) => router.push({ pathname: '/voice-language', params: { lang } })} />;
}
