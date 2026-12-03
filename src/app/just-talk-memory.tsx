import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { JustTalkMemory } from '../ui/JustTalkMemory';

/** What Just talk's friends remember; `language` puts that friend first. */
export default function JustTalkMemoryRoute() {
  const { language } = useLocalSearchParams<{ language?: string }>();
  return <JustTalkMemory language={language && language in LANGUAGES ? (language as Language) : undefined} />;
}
