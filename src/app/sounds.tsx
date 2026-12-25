import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { OnTable } from '../ui/look';
import { SoundGuideScreen } from '../ui/SoundGuideScreen';

/** How a language sounds, from its path on Today (src/core/fromZero.ts), and its IPA tab (`tab=ipa`) from a card's IPA sheet (IpaSheet.tsx). */
export default function SoundsRoute() {
  const { language, tab } = useLocalSearchParams<{ language: string; tab?: string }>();
  if (!language || !(language in LANGUAGES)) return <Redirect href="/" />;
  return <OnTable><SoundGuideScreen language={language as Language} initialTab={tab === 'ipa' ? 'ipa' : 'spelling'} /></OnTable>;
}
