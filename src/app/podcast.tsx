import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

/**
 * A link to one podcast, for a dundundun task (franki://podcast?feed=...&language=ru): `feed` is the
 * show's feed or its Apple Podcasts link, and `language` the one its episodes are read in, which
 * Read along prepares them in and Download new episodes keeps. Opens the show's page, as a tap on a
 * followed show on Listen does; with no feed, the sheet to find one.
 */
export default function PodcastLinkRoute() {
  const { feed, language } = useLocalSearchParams<{ feed?: string; language?: string }>();
  if (feed) return <Redirect href={{ pathname: '/show', params: { feed, ...(language ? { language } : {}) } }} />;
  return <Redirect href={{ pathname: '/read-write', params: { kind: 'podcast', ...(language ? { language } : {}) } }} />;
}
