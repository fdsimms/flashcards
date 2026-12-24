import React from 'react';
import { View } from 'react-native';
import { progressFraction, progressText } from '../anki/sync/progress';
import { syncStatusText } from '../anki/sync/runSync';
import type { SyncSettings } from '../db/ankiLink';
import { CardStack } from './CardPile';
import { Button, ErrorNote, Icon, ProgressBar, Text } from './kit';
import { space, type, usePaper } from './theme';
import { useSyncProgress } from './useSyncProgress';

/**
 * The card at the top of Sync: when the last sync was, or how far this one has got, or why it failed, over Sync now.
 * What a sync is doing comes from `useSyncProgress`, a store of its own, so a count ticking redraws only this card.
 */
export function SyncStatusCard({ settings, last, syncing, onSync }: {
  settings: SyncSettings;
  /** What the last sync from this screen said, in place of when it was, and when the one before it had been. */
  last?: { line: string; before: string | null };
  syncing: boolean;
  onSync: () => void;
}) {
  const c = usePaper();
  const progress = useSyncProgress();
  // The check is for a sync that worked, so not beside "Offline." or "Sync canceled."
  const worked = !!settings.lastSyncAt && settings.lastSyncAt !== last?.before;
  const fraction = progress ? progressFraction(progress) : undefined;
  return (
    <CardStack>
      <View style={{ gap: space.m }}>
        {syncing && progress ? (
          <>
            <Text accessibilityLiveRegion="polite" style={{ ...type.headline, color: c.text, fontVariant: ['tabular-nums'] }}>{progressText(progress)}</Text>
            {fraction !== undefined ? <ProgressBar value={fraction} label="Progress of the sync" /> : null}
          </>
        ) : settings.lastError ? <ErrorNote message={settings.lastError} /> : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            {worked ? <Icon name="checkmark" size={18} color={c.goodInk} weight="semibold" /> : null}
            <Text style={{ ...type.headline, color: c.text, flex: 1 }}>{last?.line ?? syncStatusText(settings, new Date())}</Text>
          </View>
        )}
        <Button label="Sync now" onPress={onSync} busy={syncing} busyLabel="Syncing" />
      </View>
    </CardStack>
  );
}
