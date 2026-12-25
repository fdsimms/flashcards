import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { OnTable } from '../ui/look';
import { SentenceFrames } from '../ui/SentenceFrames';

/** A deck's Sentence frames, from Skill cards. */
export default function SentenceFramesRoute() {
  const router = useRouter();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <OnTable><SentenceFrames deck={deck} onWords={() => router.push({ pathname: '/frame-words', params: { deck } })} onNew={() => router.push({ pathname: '/frame-edit', params: { deck } })} onEdit={(id) => router.push({ pathname: '/frame-edit', params: { deck, id } })} /></OnTable>;
}
