import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { TakesCheck } from '../ui/TakesCheck';
import { leaveScreen } from '../ui/leaveScreen';
import { DECKS_PATH } from '../ui/tabPaths';

/** Check the sentences written for the words of the deck named by the `deck` parameter, from its Skill cards. */
export default function TakesCheckRoute() {
  const router = useRouter();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <TakesCheck deck={deck} onDone={() => leaveScreen(router, DECKS_PATH)} />;
}
