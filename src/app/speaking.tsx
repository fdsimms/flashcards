import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { SpeakingSettings } from '../ui/SpeakingSettings';

/** Settings > Speaking: Answer by speaking, and the languages this iPhone can hear. */
export default function SpeakingRoute() {
  const { repo } = useApp();
  const { setting } = useLocalSearchParams<{ setting?: string }>();
  return <SpeakingSettings repo={repo} setting={setting} />;
}
