import React from 'react';
import { View } from 'react-native';
import type { EvaluateResult, OptimizeResult } from '../anki/fsrsOptimize';
import { changeToGoBackFrom, serverDate, SUGGESTED_REVIEWS, weightsLabel } from '../core/fsrsFit';
import type { AnkiLink } from '../db/ankiLink';
import type { FsrsChangeView } from './FsrsChangeSheet';
import { Button, Group, Help, NavRow, Section, Text, ValueRow } from './kit';
import { space, type, useTheme } from './theme';
import { useFsrsAuto } from './useFsrsAuto';
import { showFsrsResult, useFsrsServer } from './useFsrsServer';
import { dateLabel } from './WeightsRow';

/**
 * Anki options, Scheduling's FSRS weights: the preset's weights, the answers they'd be fitted to, and
 * Evaluate and Optimize, which run on the user's server with Anki's own code (useFsrsServer.ts) and open
 * their result as a sheet (FsrsResult.tsx), where new weights are applied only when asked. The server
 * also optimizes once a month by itself (useFsrsAuto.ts): what it found waits here and on Decks, and the
 * preset's last change opens with a way back to the weights before it (FsrsChangeSheet.tsx).
 */
export function FsrsSection({ repo, deck, presetId, presetName, weights, reviews, decks }: { repo: AnkiLink; deck: string; presetId: number; presetName: string; weights: number[]; reviews: number; decks: number }) {
  const c = useTheme();
  const { busy, ask } = useFsrsServer(repo);
  const { auto, ready } = useFsrsAuto();
  const found = ready.find((p) => p.preset_id === presetId);
  const last = auto.get(presetId)?.last;
  const showChange = () => {
    if (!last) return;
    const view: FsrsChangeView = { preset: presetName, change: last, canGoBack: !!changeToGoBackFrom(auto.get(presetId), weights) };
    showFsrsResult(deck, 'change', view);
  };
  const run = async (kind: 'evaluate' | 'optimize') => {
    const out = await ask<EvaluateResult | OptimizeResult>({ action: kind, deck }, kind === 'evaluate' ? "Couldn't evaluate the weights" : "Couldn't optimize the weights");
    if (out) showFsrsResult(deck, kind, out);
  };
  const few = reviews < SUGGESTED_REVIEWS;
  return (
    <Section
      title="FSRS weights"
      footer={(
        <Help>
          {`Runs on your server with Anki's own optimizer, from every review of the ${decks === 1 ? 'deck' : `${decks} decks`} on this preset. Nothing changes until you apply it. Your server also optimizes once a month and says here and on Decks when it finds weights that fit better.`}
          {few ? ` Anki suggests about ${SUGGESTED_REVIEWS.toLocaleString('en-US')} reviews before optimizing; with fewer it may keep the weights as they are.` : ''}
        </Help>
      )}
    >
      <Group>
        <ValueRow first label="Weights"><Text style={{ ...type.body, color: c.textSecondary }}>{weightsLabel(weights)}</Text></ValueRow>
        <ValueRow label="Reviews on the preset"><Text style={{ ...type.body, color: c.textSecondary }}>{reviews.toLocaleString('en-US')}</Text></ValueRow>
        {found ? <NavRow label="New weights are ready" detail={`Found ${dateLabel(serverDate(found.found_at))}`} onPress={() => showFsrsResult(deck, 'optimize', found, { found: true })} /> : null}
        {last ? <NavRow label="Last change" detail={dateLabel(serverDate(last.at))} onPress={showChange} /> : null}
      </Group>
      <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.s }}>
        <View style={{ flex: 1 }}><Button label="Evaluate" variant="secondary" size="small" onPress={() => void run('evaluate')} busy={busy === 'evaluate'} disabled={!!busy} /></View>
        <View style={{ flex: 1 }}><Button label="Optimize" variant="secondary" size="small" onPress={() => void run('optimize')} busy={busy === 'optimize'} disabled={!!busy} /></View>
      </View>
    </Section>
  );
}
