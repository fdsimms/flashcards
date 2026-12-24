import React from 'react';
import { LANGUAGES } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { OnPaper } from '../ui/look';
import { NorwegianTonesSheet } from '../ui/NorwegianTonesSheet';
import { usePhoneSpeech } from '../ui/usePhoneSpeech';

/** What Norwegian's two word tones are, from a card's tone chip (NorwegianToneChip.tsx). */
export default function NorwegianTonesRoute() {
  const { repo } = useApp();
  const speech = usePhoneSpeech(repo);
  return <OnPaper><NorwegianTonesSheet onSay={(word) => void speech.sayWord(word, LANGUAGES.nb.speech)} /></OnPaper>;
}
