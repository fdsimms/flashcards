import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { countWeightsReschedule } from '../anki/presetsService';
import { failureText } from '../core/failure';
import { rescheduleChoice, type FitVerdict } from '../core/fsrsFit';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { CheckRow, ErrorNote, Group, Help, Section, Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

/**
 * How many review cards a change of this deck's preset weights reaches (`countWeightsReschedule`), read
 * when the sheet opens so the due-date choice can show it. `count` is undefined while it is read, and
 * `error` says what to do when it couldn't be; `enabled` false skips the read (a sheet with nothing to apply).
 */
export function useRescheduleCount(repo: Repo & AnkiLink, deck: string, enabled: boolean) {
  const [state, setState] = useState<{ count?: number; error?: string }>({});
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    // The sheet can close, or be retried, while the read runs: only the latest read may set the state.
    let current = true;
    setState({});
    countWeightsReschedule(repo, deck).then(
      (count) => { if (current) setState({ count }); },
      (e) => { if (current) setState({ error: failureText(e, { what: "Couldn't count the cards to reschedule.", next: 'Try again.' }) }); },
    );
    return () => { current = false; };
  }, [repo, deck, enabled, attempt]);
  return { ...state, retry: () => setAttempt((n) => n + 1) };
}

/** The sheet's one-line answer on whether the new weights are worth applying (`fitVerdict`). */
export function FitVerdictCard({ verdict }: { verdict: FitVerdict }) {
  const c = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${verdict.tag}. ${verdict.headline} ${verdict.detail}`}
      style={{ backgroundColor: verdict.recommend ? c.goodFill : c.fill, borderRadius: radius.l, ...smooth, padding: space.l, gap: space.xs }}
    >
      <Text style={{ ...type.overline, color: verdict.recommend ? c.goodInk : c.textSecondary }}>{verdict.tag}</Text>
      <Text style={{ ...type.headline, color: c.text }}>{verdict.headline}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{verdict.detail}</Text>
    </View>
  );
}

/**
 * Keep due dates or reschedule the `count` cards, chosen on the sheet before the button is pressed. With
 * no cards to move there is nothing to choose, so it draws nothing. Where the count couldn't be read it
 * says so and offers a retry, since the button waits on it.
 */
export function RescheduleChoice({ count, error, retry, reschedule, onChange, preset, weights }: {
  count: number | undefined;
  error: string | undefined;
  retry: () => void;
  reschedule: boolean;
  onChange: (reschedule: boolean) => void;
  preset: string;
  weights: 'new' | 'earlier';
}) {
  if (error) return <ErrorNote message={error} onRetry={retry} />;
  if (!count) return null;
  const copy = rescheduleChoice(count, preset, weights);
  return (
    <Section title={copy.heading} footer={<Help>{copy.footer}</Help>}>
      <Group accessibilityRole="radiogroup">
        <CheckRow first label={copy.keep.label} hint={copy.keep.hint} selected={!reschedule} onPress={() => onChange(false)} />
        <CheckRow label={copy.move.label} hint={copy.move.hint} selected={reschedule} onPress={() => onChange(true)} />
      </Group>
    </Section>
  );
}
