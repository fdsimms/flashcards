import React from 'react';
import { Text, View } from 'react-native';
import type { EvaluateResult, OptimizeResult } from '../anki/fsrsOptimize';
import { SUGGESTED_REVIEWS, weightsLabel } from '../core/fsrsFit';
import type { AnkiLink } from '../db/ankiLink';
import { Button, Group, Help, Section, ValueRow } from './kit';
import { space, type, useTheme } from './theme';
import { showFsrsResult, useFsrsServer } from './useFsrsServer';

/**
 * Anki options, Scheduling's FSRS weights: the preset's weights, the answers they'd be fitted to, and
 * Evaluate and Optimize, which run on the user's server with Anki's own code (useFsrsServer.ts) and open
 * their result as a sheet (FsrsResult.tsx), where new weights are applied only when asked.
 */
export function FsrsSection({ repo, deck, weights, reviews, decks }: { repo: AnkiLink; deck: string; weights: number[]; reviews: number; decks: number }) {
  const c = useTheme();
  const { busy, ask } = useFsrsServer(repo);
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
          {`Runs on your server with Anki's own optimizer, from every review of the ${decks === 1 ? 'deck' : `${decks} decks`} on this preset. Nothing changes until you apply it.`}
          {few ? ` Anki suggests about ${SUGGESTED_REVIEWS.toLocaleString('en-US')} reviews before optimizing; with fewer it may keep the weights as they are.` : ''}
        </Help>
      )}
    >
      <Group>
        <ValueRow first label="Weights"><Text style={{ ...type.body, color: c.textSecondary }}>{weightsLabel(weights)}</Text></ValueRow>
        <ValueRow label="Reviews on the preset"><Text style={{ ...type.body, color: c.textSecondary }}>{reviews.toLocaleString('en-US')}</Text></ValueRow>
      </Group>
      <View style={{ flexDirection: 'row', gap: space.s, marginTop: space.s }}>
        <View style={{ flex: 1 }}><Button label="Evaluate" variant="secondary" size="small" onPress={() => void run('evaluate')} busy={busy === 'evaluate'} disabled={!!busy} /></View>
        <View style={{ flex: 1 }}><Button label="Optimize" variant="secondary" size="small" onPress={() => void run('optimize')} busy={busy === 'optimize'} disabled={!!busy} /></View>
      </View>
    </Section>
  );
}
