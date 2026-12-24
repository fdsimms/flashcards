import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { OnTable } from '../ui/look';
import { SkillCards } from '../ui/SkillCards';
import { leaveScreen } from '../ui/leaveScreen';
import { DECKS_PATH } from '../ui/tabPaths';

/** Add skill cards to the deck named by the `deck` parameter, from its options. */
export default function SkillCardsRoute() {
  const router = useRouter();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <OnTable><SkillCards deck={deck} onDone={() => leaveScreen(router, DECKS_PATH)} onFrames={() => router.push({ pathname: '/sentence-frames', params: { deck } })} onTakes={() => router.push({ pathname: '/takes-check', params: { deck } })} /></OnTable>;
}
