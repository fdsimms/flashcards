import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { FrameWords } from '../ui/FrameWords';
import { OnTable } from '../ui/look';

/** The words that feed a deck's Sentence frames, from the Sentence frames screen. */
export default function FrameWordsRoute() {
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <OnTable><FrameWords deck={deck} /></OnTable>;
}
