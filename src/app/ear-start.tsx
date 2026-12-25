import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import type { EarMode } from '../tools/earTraining/questions';
import { EarStart } from '../ui/EarStart';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { DECKS_PATH } from '../ui/tabPaths';

/** The step ear training's chords or notes start at, from the Ear training screen. */
export default function EarStartRoute() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode: EarMode }>();
  return <OnTable><EarStart mode={mode === 'notes' ? 'notes' : 'chords'} onDone={() => leaveScreen(router, DECKS_PATH)} /></OnTable>;
}
