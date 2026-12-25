import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { EAR_GROUPS, type EarGroup, type EarMode } from '../tools/earTraining/questions';
import { EarSteps } from '../ui/EarSteps';
import { OnTable } from '../ui/look';

/** One group of ear training's steps, from the Ear training screen. */
export default function EarStepsRoute() {
  const { mode, group } = useLocalSearchParams<{ mode: EarMode; group: EarGroup }>();
  return <OnTable><EarSteps mode={mode === 'notes' ? 'notes' : 'chords'} group={group in EAR_GROUPS ? group : 'key'} /></OnTable>;
}
