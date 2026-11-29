import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, ScrollView, Text } from 'react-native';
import type { ApplyResult, EvaluateResult, Fit, OptimizeResult } from '../anki/fsrsOptimize';
import { countWeightsReschedule } from '../anki/presetsService';
import { failureText } from '../core/failure';
import { fromReviews, logLoss, nothingToApply, rmse } from '../core/fsrsFit';
import { moveRescheduleQuestion } from '../core/presetNames';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Button, Group, Help, Screen, SECTION_GAP, ValueRow } from './kit';
import { readable, space, type, useTheme } from './theme';
import { useFsrsServer } from './useFsrsServer';

/**
 * What Evaluate or Optimize found (FsrsSection.tsx), as a sheet: how well the current weights, and new
 * ones, predict the preset's history (log loss and RMSE, as Anki's Evaluate shows them), and the decks it
 * reaches. Apply asks whether to reschedule (with the count), then has the server save the new weights as
 * Anki's deck options do and syncs them here. Keep current changes nothing.
 */
export function FsrsResult({ repo, deck, kind, result }: { repo: Repo & AnkiLink; deck: string; kind: 'evaluate' | 'optimize'; result: EvaluateResult | OptimizeResult }) {
  const c = useTheme();
  const { busy, ask } = useFsrsServer(repo);
  const [applied, setApplied] = useState(false);
  const opt = kind === 'optimize' ? (result as OptimizeResult) : undefined;
  const ev = kind === 'evaluate' ? (result as EvaluateResult) : undefined;
  const none = opt ? nothingToApply(opt) : undefined;

  const apply = async () => {
    if (!opt) return;
    let count = 0;
    try {
      count = await countWeightsReschedule(repo, deck);
    } catch (e) {
      Alert.alert("Couldn't apply the weights", failureText(e, { next: 'Try again.' }));
      return;
    }
    const go = async (reschedule: boolean) => {
      const out = await ask<ApplyResult>({ action: 'apply', deck, preset_id: opt.preset_id, params: opt.new_params, reschedule }, "Couldn't apply the weights");
      if (!out) return;
      setApplied(true);
      router.back();
    };
    if (count === 0) { void go(false); return; }
    const q = moveRescheduleQuestion(count);
    Alert.alert(q.title, q.message, [
      { text: 'Reschedule', isPreferred: true, onPress: () => void go(true) },
      { text: 'Keep dates', onPress: () => void go(false) },
      { text: 'Cancel', style: 'cancel' },
    ], { cancelable: false });
  };

  const value = (f: Fit | null | undefined, show: (f: Fit) => string) => (f ? show(f) : '–');
  const both = (pick: (f: Fit) => string) => `${value(opt?.current_fit, pick)} → ${value(opt?.new_fit, pick)}`;
  const reviews = opt ? opt.reviews_used : ev!.reviews;
  const decks = result.decks_sharing_it;

  return (
    <Screen
      title={opt ? 'New FSRS weights' : 'Evaluate'}
      largeTitle={false}
      footer={opt && !none ? (
        <>
          <Button label="Apply" onPress={() => void apply()} busy={busy === 'apply'} disabled={!!busy || applied} />
          <Button label="Keep current" variant="secondary" onPress={() => router.back()} disabled={!!busy} />
        </>
      ) : <Button label="Done" variant="secondary" onPress={() => router.back()} />}
    >
      <ScrollView contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        <Help>{fromReviews(reviews, decks)}</Help>
        {opt && !none ? (
          <Group>
            <ValueRow first label="Log loss"><Text style={{ ...type.body, color: c.text }}>{both(logLoss)}</Text></ValueRow>
            <ValueRow label="RMSE"><Text style={{ ...type.body, color: c.text }}>{both(rmse)}</Text></ValueRow>
          </Group>
        ) : ev?.fit ? (
          <Group>
            <ValueRow first label="Log loss"><Text style={{ ...type.body, color: c.text }}>{logLoss(ev.fit)}</Text></ValueRow>
            <ValueRow label="RMSE"><Text style={{ ...type.body, color: c.text }}>{rmse(ev.fit)}</Text></ValueRow>
          </Group>
        ) : null}
        <Help>
          {none ?? (opt
            ? `Lower is better for both. Applying gives every card on "${opt.preset}" a memory state worked out again for these weights, then asks whether to reschedule them.`
            : ev?.fit ? 'Lower is better for both. Optimize to see whether new weights would do better.'
              : 'There are too few reviews yet for Anki to evaluate these weights.')}
        </Help>
      </ScrollView>
    </Screen>
  );
}
