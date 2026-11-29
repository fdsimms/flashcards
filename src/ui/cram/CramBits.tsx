import React from 'react';
import { Text, View } from 'react-native';
import type { CramStage } from '../../core/cram';
import { candidateChips, type LessonWordCandidate } from '../../core/lessonWords';
import { Icon, Tappable } from '../kit';
import { MIN_TAP, radius, space, type, useTheme } from '../theme';

/**
 * The small pieces the cram screens share: a pill to tap (a day on the new cram's sheet, a
 * suggestion on the cram's page) and a row with a check circle (Start with, Add, lesson mode), so
 * the four screens that check things off draw them the same way.
 */

/** A tappable pill. `selected` fills it with the accent; `ink` and `fill` color an unselected one (a suggestion's kind). */
export function Pill({ label, selected, onPress, ink, fill, icon, accessibilityLabel }: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  ink?: string;
  fill?: string;
  icon?: Parameters<typeof Icon>[0]['name'];
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  const color = selected ? c.onAccent : ink ?? c.text;
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={{ top: 2, bottom: 2 }}
      scaleTo={0.95}
      style={{
        minHeight: MIN_TAP - 4, flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, paddingHorizontal: space.m + 2,
        borderRadius: radius.pill, backgroundColor: selected ? c.accent : fill ?? c.surface,
      }}
    >
      {icon ? <Icon name={icon} size={14} color={color} weight="semibold" /> : null}
      <Text style={{ ...type.subhead, color, fontWeight: selected || ink ? '600' : '400' }}>{label}</Text>
    </Tappable>
  );
}

/**
 * How common a looked-up word is and how it is said, as small chips under its meaning (Add, Make cards, Add a word). Claude's
 * judgment, not a dictionary's, so the screens that show it say so. Nothing when there is nothing worth saying.
 */
export function CandidateChips({ word }: { word: LessonWordCandidate }) {
  const c = useTheme();
  const chips = candidateChips(word);
  if (!chips.length) return null;
  const ink = { plain: c.textSecondary, good: c.goodInk, note: c.warningInk } as const;
  const fill = { plain: c.surface, good: c.goodFill, note: c.warningFill } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs + 2, paddingTop: 2 }}>
      {chips.map((chip) => (
        <View key={chip.label} style={{ backgroundColor: fill[chip.tone], borderRadius: radius.pill, paddingVertical: 3, paddingHorizontal: space.s }}>
          <Text style={{ ...type.caption, color: ink[chip.tone] }}>{chip.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Where a new cram's planning is: a bar for each step, the ones reached filled, and "Step 1 of 2". */
export function PlanSteps({ step, of }: { step: number; of: number }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs }} accessible accessibilityLabel={`Step ${step} of ${of}`}>
      <View style={{ flexDirection: 'row', gap: space.xs }}>
        {Array.from({ length: of }, (_, i) => <View key={i} style={{ flex: 1, height: 4, borderRadius: radius.pill, backgroundColor: i < step ? c.accent : c.fill }} />)}
      </View>
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Step ${step} of ${of}`}</Text>
    </View>
  );
}

const STAGES: { key: CramStage; label: string }[] = [
  { key: 'plan', label: 'Plan' },
  { key: 'prepare', label: 'Prepare' },
  { key: 'lesson', label: 'Lesson' },
  { key: 'wrap', label: 'Wrap up' },
];

/** The four stages of a cram (`stageOf`), the one it's in marked and the ones before it done. */
export function StageTrack({ stage }: { stage: CramStage }) {
  const c = useTheme();
  const at = STAGES.findIndex((s) => s.key === stage);
  return (
    <View style={{ flexDirection: 'row', gap: space.xs }} accessible accessibilityLabel={`Stage: ${STAGES[at].label}, ${at + 1} of ${STAGES.length}`}>
      {STAGES.map((s, i) => (
        <View key={s.key} style={{ flex: 1, gap: space.xs, alignItems: 'center' }}>
          <Text style={{ ...type.caption, color: i === at ? c.accentInk : i < at ? c.textSecondary : c.textTertiary, fontWeight: i === at ? '600' : '400' }}>{s.label}</Text>
          <View style={{ alignSelf: 'stretch', height: 3, borderRadius: radius.pill, backgroundColor: i === at ? c.accent : i < at ? c.accentFill : c.fill }} />
        </View>
      ))}
    </View>
  );
}
