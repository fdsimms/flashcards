import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { SpeakingSettings } from '../ui/SpeakingSettings';

/** Settings > Speaking: Answer by speaking, and the languages this iPhone can hear. */
export default function SpeakingRoute() {
  const { repo } = useApp();
  const { setting } = useLocalSearchParams<{ setting?: string }>();
  return <OnTable><SpeakingSettings repo={repo} setting={setting} /></OnTable>;
}
