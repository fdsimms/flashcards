import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import type { ApplyResult } from '../anki/fsrsOptimize';
import { chosenLabel, serverDate, type FsrsChange } from '../core/fsrsFit';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { RescheduleChoice, useRescheduleCount } from './FsrsApplyChoice';
import { Button, Group, Help, Screen, SECTION_GAP } from './kit';
import { SHEET_PAD } from './TableSheet';
import { hairline, readable, space, useTheme } from './theme';
import { useFsrsServer } from './useFsrsServer';
import { dateLabel, WeightsRow } from './WeightsRow';

/** What the sheet is given: the preset's last change, and whether its weights are still the ones that change left. */
export interface FsrsChangeView { preset: string; change: FsrsChange; canGoBack: boolean }

/**
 * A preset's last change of FSRS weights (FsrsSection.tsx), as a sheet: when, and the weights before and
 * now. Going back has the server save the earlier ones as Anki's deck options do, with the due-date choice
 * (keep, or reschedule the cards) made on the sheet as it is for applying new weights (FsrsResult.tsx), and
 * is then itself the last change, so it can be undone from here the same way.
 */
export function FsrsChangeSheet({ repo, deck, view }: { repo: Repo & AnkiLink; deck: string; view: FsrsChangeView }) {
  const { busy, ask } = useFsrsServer(repo);
  const { preset, change, canGoBack } = view;
  const c = useTheme();
  const [reschedule, setReschedule] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const { count, error, retry } = useRescheduleCount(repo, deck, canGoBack);
  const goBack = async () => {
    if (count === undefined) return;
    if (await ask<ApplyResult>({ action: 'revert', deck, reschedule: count > 0 && reschedule }, "Couldn't go back to the earlier weights")) router.back();
  };
  return (
    <Screen
      onFooterLayout={setFooterHeight}
      footerStyle={{ backgroundColor: c.bg, borderTopWidth: hairline, borderColor: c.border }}
      title="Last change"
      largeTitle={false}
      footer={(
        <>
          {canGoBack ? <Button label={chosenLabel('Go back', 'Go back to the earlier weights', count ?? 0, reschedule)} onPress={() => void goBack()} busy={busy === 'revert'} disabled={!!busy || count === undefined} /> : null}
          <Button label="Done" variant="secondary" onPress={() => router.back()} disabled={!!busy} />
        </>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingTop: space.l, paddingBottom: space.l + footerHeight, gap: SECTION_GAP }}>
        <Help>{`The weights of "${preset}" changed on ${dateLabel(serverDate(change.at))}.`}</Help>
        <Group>
          <WeightsRow first label="Earlier weights" weights={change.previous} />
          <WeightsRow label={canGoBack ? 'Current weights' : 'Weights after that change'} weights={change.params} />
        </Group>
        {canGoBack
          ? <RescheduleChoice count={count} error={error} retry={retry} reschedule={reschedule} onChange={setReschedule} preset={preset} weights="earlier" />
          : <Help>The weights have changed again since, e.g. in Anki, so there are no earlier ones to go back to.</Help>}
      </ScrollView>
    </Screen>
  );
}
