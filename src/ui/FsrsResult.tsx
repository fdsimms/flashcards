import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import type { ApplyResult, EvaluateResult, Fit, OptimizeResult } from '../anki/fsrsOptimize';
import { chosenLabel, fitVerdict, fromReviews, logLoss, nothingToApply, rmse, serverDate, type FsrsProposal } from '../core/fsrsFit';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { FitVerdictCard, RescheduleChoice, useRescheduleCount } from './FsrsApplyChoice';
import { Button, Group, Help, Screen, SECTION_GAP, Text, TextButton, ValueRow } from './kit';
import { SHEET_PAD } from './TableSheet';
import { hairline, readable, space, type, useTheme } from './theme';
import { useFsrsServer } from './useFsrsServer';
import { dateLabel, WeightsRow } from './WeightsRow';

/**
 * What Evaluate or Optimize found (FsrsSection.tsx), as a sheet: for new weights, whether they are worth
 * applying, how well the current weights and the new ones predict the preset's history (log loss and
 * RMSE, as Anki's Evaluate shows them), and the decks it reaches. The due-date choice (keep, or
 * reschedule the cards) is made on the sheet, with the count, and Apply has the server save the new weights as
 * Anki's deck options do and syncs them here. Keep current weights changes nothing.
 *
 * With `found` the result is one the server's monthly check kept (Inbox.tsx): the sheet says
 * when, and Keep current weights tells the server to drop it, so the row in Needs a look goes too.
 */
export function FsrsResult({ repo, deck, kind, result, found }: { repo: Repo & AnkiLink; deck: string; kind: 'evaluate' | 'optimize'; result: EvaluateResult | OptimizeResult; found?: boolean }) {
  const c = useTheme();
  const { busy, ask } = useFsrsServer(repo);
  const [applied, setApplied] = useState(false);
  const [reschedule, setReschedule] = useState(false);
  const [showWeights, setShowWeights] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const opt = kind === 'optimize' ? (result as OptimizeResult) : undefined;
  const ev = kind === 'evaluate' ? (result as EvaluateResult) : undefined;
  const none = opt ? nothingToApply(opt) : undefined;
  const applying = !!opt && !none;
  const { count, error, retry } = useRescheduleCount(repo, deck, applying);

  const apply = async () => {
    if (!opt || count === undefined) return;
    const out = await ask<ApplyResult>({ action: 'apply', deck, preset_id: opt.preset_id, params: opt.new_params, reschedule: count > 0 && reschedule }, "Couldn't apply the weights");
    if (!out) return;
    setApplied(true);
    router.back();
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
      onFooterLayout={setFooterHeight}
      footerStyle={{ backgroundColor: c.bg, borderTopWidth: hairline, borderColor: c.border }}
      title={opt ? 'New FSRS weights' : 'Evaluate'}
      largeTitle={false}
      footer={applying ? (
        <>
          <Button label={chosenLabel('Apply', 'Apply', count ?? 0, reschedule)} onPress={() => void apply()} busy={busy === 'apply'} disabled={!!busy || applied || count === undefined} />
          <Button label="Keep current weights" variant="secondary" onPress={() => void keep()} busy={busy === 'dismiss'} disabled={!!busy} />
        </>
      ) : <Button label="Done" variant="secondary" onPress={() => router.back()} />}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingTop: space.l, paddingBottom: space.l + footerHeight, gap: SECTION_GAP }}>
        {opt && applying ? <FitVerdictCard verdict={fitVerdict(opt)} /> : null}
        <Help>{foundAt !== undefined ? `Found by your server's monthly check on ${dateLabel(serverDate(foundAt))}. ` : ''}{fromReviews(reviews, decks)}</Help>
        {opt && applying ? (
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
            ? 'Lower is better for both.'
            : ev?.fit ? 'Lower is better for both. Optimize to see whether new weights would do better.'
              : 'There are too few reviews yet for Anki to evaluate these weights.')}
        </Help>
        {opt && applying ? (
          <>
            <RescheduleChoice count={count} error={error} retry={retry} reschedule={reschedule} onChange={setReschedule} preset={opt.preset} weights="new" />
            <TextButton label={showWeights ? 'Hide weights' : 'Show weights'} chevron={showWeights ? 'up' : 'down'} onPress={() => setShowWeights((v) => !v)} accessibilityState={{ expanded: showWeights }} style={{ alignSelf: 'flex-start' }} />
            {showWeights ? (
              <Group>
                <WeightsRow first label="Current weights" weights={opt.current_params} />
                <WeightsRow label="New weights" weights={opt.new_params} />
              </Group>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
