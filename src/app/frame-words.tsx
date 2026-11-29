import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { FrameWords } from '../ui/FrameWords';

/** The words that feed a deck's Sentence frames, from the Sentence frames screen. */
export default function FrameWordsRoute() {
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <FrameWords deck={deck} />;
}
