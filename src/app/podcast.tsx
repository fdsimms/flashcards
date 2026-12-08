import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';

/**
 * A link to one podcast, for a dundundun task (franki://podcast?feed=...&language=ru): `feed` is the
 * show's feed or its Apple Podcasts link, and `language` the one its episodes are read in, which
 * Read along prepares them in and Download new episodes keeps. Opens the show's episode list, as a
 * tap on a followed show on Listen does.
 */
export default function PodcastLinkRoute() {
  const { feed, language } = useLocalSearchParams<{ feed?: string; language?: string }>();
  return <Redirect href={{ pathname: '/read-write', params: { kind: 'podcast', ...(feed ? { feed } : {}), ...(language ? { language } : {}) } }} />;
}
