import React from 'react';
import { decksPhrase } from '../core/fsrsFit';
import { deckShortName } from './deckShortName';
import { Banner } from './kit';
import { Reveal } from './motion';
import { useTheme } from './theme';
import { useFsrsAuto } from './useFsrsAuto';
import { showFsrsResult } from './useFsrsServer';

/**
 * On Decks: new FSRS weights the server's monthly check found for a preset, one notice each, naming the
 * decks they'd reach. A tap opens them beside the current ones (FsrsResult.tsx), to apply or to keep the
 * current ones; either answer takes the notice away. Nothing about scheduling changes until Apply.
 */
export function FsrsReadyBanners() {
  const c = useTheme();
  const { ready } = useFsrsAuto();
  return (
    <>
      {ready.map((p) => (
        <Reveal key={p.preset_id}>
          <Banner
            icon="slider.horizontal.3"
            iconColor={c.accent}
            title={`New FSRS weights for ${decksPhrase(p.decks_sharing_it.map(deckShortName))}`}
            hint="Tap to compare them with the current ones"
            onPress={() => showFsrsResult(p.decks_sharing_it[0], 'optimize', p, { found: true })}
          />
        </Reveal>
      ))}
    </>
  );
}
