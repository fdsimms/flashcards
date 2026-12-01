import { router } from 'expo-router';
import React from 'react';
import { ScrollView } from 'react-native';
import type { ApplyResult } from '../anki/fsrsOptimize';
import { serverDate, type FsrsChange } from '../core/fsrsFit';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Button, Group, Help, Screen, SECTION_GAP } from './kit';
import { readable, space } from './theme';
import { askReschedule, useFsrsServer } from './useFsrsServer';
import { dateLabel, WeightsRow } from './WeightsRow';

/** What the sheet is given: the preset's last change, and whether its weights are still the ones that change left. */
export interface FsrsChangeView { preset: string; change: FsrsChange; canGoBack: boolean }

/**
 * A preset's last change of FSRS weights (FsrsSection.tsx), as a sheet: when, and the weights before and
 * now. Going back has the server save the earlier ones as Anki's deck options do, after asking whether to
 * reschedule, and is then itself the last change, so it can be undone from here the same way.
 */
export function FsrsChangeSheet({ repo, deck, view }: { repo: Repo & AnkiLink; deck: string; view: FsrsChangeView }) {
  const { busy, ask } = useFsrsServer(repo);
  const { preset, change, canGoBack } = view;
  const goBack = () => askReschedule(repo, deck, "Couldn't go back to the earlier weights", async (reschedule) => {
    if (await ask<ApplyResult>({ action: 'revert', deck, reschedule }, "Couldn't go back to the earlier weights")) router.back();
  });
  return (
    <Screen
      title="Last change"
      largeTitle={false}
      footer={(
        <>
          {canGoBack ? <Button label="Go back to the earlier weights" onPress={() => void goBack()} busy={busy === 'revert'} disabled={!!busy} /> : null}
          <Button label="Done" variant="secondary" onPress={() => router.back()} disabled={!!busy} />
        </>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        <Help>{`The weights of "${preset}" changed on ${dateLabel(serverDate(change.at))}.`}</Help>
        <Group>
          <WeightsRow first label="Earlier weights" weights={change.previous} />
          <WeightsRow label={canGoBack ? 'Current weights' : 'Weights after that change'} weights={change.params} />
        </Group>
        <Help>
          {canGoBack
            ? `Going back gives every card on "${preset}" a memory state worked out again for the earlier weights, then asks whether to reschedule them.`
            : 'The weights have changed again since, e.g. in Anki, so there are no earlier ones to go back to.'}
        </Help>
      </ScrollView>
    </Screen>
  );
}
