import React from 'react';
import { KEEP_NEWEST, isAuto, type AutoShow } from '../../reader/episodeDownloads';
import { Group, SwitchRow } from '../kit';
import { episodeDownloads, useEpisodeDownloads } from './episodeDownloadStore';

/**
 * A followed show's Download new episodes (docs/read-and-listen/architecture.md, "Downloading
 * episodes"), at the top of its episode list: on, its newest few download by themselves, with Franki
 * open or closed. Turning it off keeps what's already downloaded. `children`: more rows for the same
 * card (Prepare new episodes for reading along).
 */
export function ShowAutoDownload({ show, children }: { show: AutoShow; children?: React.ReactNode }) {
  const on = isAuto(useEpisodeDownloads(), show.feed);
  return (
    <Group>
      <SwitchRow
        first
        label="Download new episodes"
        hint={`Free. Keeps the newest ${KEEP_NEWEST} on this iPhone.`}
        value={on}
        // EpisodeAutoDownloads starts a pass when the list of shows changes.
        onValueChange={(next) => episodeDownloads.setAuto(show, next)}
      />
      {children}
    </Group>
  );
}
