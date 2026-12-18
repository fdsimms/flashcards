import React from 'react';
import { useApp } from '../ui/AppContext';
import { WatchListSheet } from '../ui/reader/WatchListSheet';

/** The videos of the playlist Watch was opened from, opened from its playlist bar (WatchPlaylistBar.tsx). */
export default function WatchListRoute() {
  const { reader } = useApp();
  return <WatchListSheet api={reader.api} />;
}
