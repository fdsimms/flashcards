import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { OnTable } from '../ui/look';
import { TakesCheck } from '../ui/TakesCheck';
import { leaveScreen } from '../ui/leaveScreen';
import { DECKS_PATH } from '../ui/tabPaths';

/** Check the sentences written for the words of the deck named by the `deck` parameter, from its Skill cards. */
export default function TakesCheckRoute() {
  const router = useRouter();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <OnTable><TakesCheck deck={deck} onDone={() => leaveScreen(router, DECKS_PATH)} /></OnTable>;
}
