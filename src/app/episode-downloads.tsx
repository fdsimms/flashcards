import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { EpisodeDownloads } from '../ui/reader/EpisodeDownloads';

/** Podcast episodes kept on this iPhone, and when new ones download. */
export default function EpisodeDownloadsRoute() {
  const { setting } = useLocalSearchParams<{ setting?: string }>();
  return <EpisodeDownloads setting={setting} />;
}
