import { useRouter } from 'expo-router';
import React from 'react';
import { EarTraining } from '../ui/EarTraining';
import { OnTable } from '../ui/look';

/** Ear training's cards: adding them, and how each step is doing. */
export default function EarTrainingRoute() {
  const router = useRouter();
  return <OnTable><EarTraining onStart={(mode) => router.push({ pathname: '/ear-start', params: { mode } })} onGroup={(mode, group) => router.push({ pathname: '/ear-steps', params: { mode, group } })} /></OnTable>;
}
