import { router } from 'expo-router';
import React from 'react';
import { OnTable } from '../ui/look';
import { TonePairs } from '../ui/tools/TonePairs';

/** Which one did you say?, from Situations: Thai words told apart only by their tone, said for the friend to draw. */
export default function TonePairsRoute() {
  return <OnTable><TonePairs onDone={() => router.back()} /></OnTable>;
}
