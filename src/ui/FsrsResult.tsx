import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, Text } from 'react-native';
import type { ApplyResult, EvaluateResult, Fit, OptimizeResult } from '../anki/fsrsOptimize';
import { fromReviews, logLoss, nothingToApply, rmse, serverDate, type FsrsProposal } from '../core/fsrsFit';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Button, Group, Help, Screen, SECTION_GAP, ValueRow } from './kit';
import { readable, space, type, useTheme } from './theme';
import { askReschedule, useFsrsServer } from './useFsrsServer';
import { dateLabel, WeightsRow } from './WeightsRow';

/**
 * What Evaluate or Optimize found (FsrsSection.tsx), as a sheet: how well the current weights, and new
 * ones, predict the preset's history (log loss and RMSE, as Anki's Evaluate shows them), and the decks it
 * reaches. Apply asks whether to reschedule (with the count), then has the server save the new weights as
 * Anki's deck options do and syncs them here. Keep current changes nothing.
 *
 * With `found` the result is one the server's monthly check kept (FsrsReadyBanner.tsx): the sheet says
 * when, and Keep current tells the server to drop it, so the notice on Decks goes too.
 */
export function FsrsResult({ repo, deck, kind, result, found }: { repo: Repo & AnkiLink; deck: string; kind: 'evaluate' | 'optimize'; result: EvaluateResult | OptimizeResult; found?: boolean }) {
  const c = useTheme();
  const { busy, ask } = useFsrsServer(repo);
  const [applied, setApplied] = useState(false);
  const opt = kind === 'optimize' ? (result as OptimizeResult) : undefined;
  const ev = kind === 'evaluate' ? (result as EvaluateResult) : undefined;
  const none = opt ? nothingToApply(opt) : undefined;

  const apply = async () => {
    if (!opt) return;
    await askReschedule(repo, deck, "Couldn't apply the weights", async (reschedule) => {
      const out = await ask<ApplyResult>({ action: 'apply', deck, preset_id: opt.preset_id, params: opt.new_params, reschedule }, "Couldn't apply the weights");
      if (!out) return;
      setApplied(true);
      router.back();
    });
  };
  const keep = async () => {
    // Weights found by the monthly check wait on the server until they're answered: say so there.
    if (found && opt && !(await ask({ action: 'dismiss', deck, preset_id: opt.preset_id }, "Couldn't keep the current weights"))) return;
    router.back();
  };
  const foundAt = found && opt ? (opt as FsrsProposal).found_at : undefined;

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
          <Button label="Keep current" variant="secondary" onPress={() => void keep()} busy={busy === 'dismiss'} disabled={!!busy} />
        </>
      ) : <Button label="Done" variant="secondary" onPress={() => router.back()} />}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        <Help>{foundAt !== undefined ? `Found by your server's monthly check on ${dateLabel(serverDate(foundAt))}. ` : ''}{fromReviews(reviews, decks)}</Help>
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
        {opt && !none ? (
          <Group>
            <WeightsRow first label="Current weights" weights={opt.current_params} />
            <WeightsRow label="New weights" weights={opt.new_params} />
          </Group>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
