import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { CramRound } from '../ui/cram/CramRound';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { PRACTICE_PATH } from '../ui/tabPaths';

/** A round of the cram named by `id`. */
export default function CramRoundRoute() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <OnTable><CramRound repo={useApp().repo} id={id} onDone={() => leaveScreen(router, PRACTICE_PATH)} /></OnTable>;
}
