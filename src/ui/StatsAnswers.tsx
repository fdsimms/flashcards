import React from 'react';
import { View } from 'react-native';
import { percent, type AnswerButtons, type ButtonCounts, type HourAnswers, type Rate, type RetentionRow } from '../core/stats';
import { Help, Text } from './kit';
import { Bars } from './StatsBars';
import { PartsBar, StatSection, Swatch } from './StatsPieces';
import { hairline, space, type, useTheme } from './theme';

const BUTTONS = ['Again', 'Hard', 'Good', 'Easy'] as const;

/** An hour on the clock as people say it: "7 AM", "12 PM". */
function hourText(hour: number): string {
  return `${hour % 12 || 12} ${hour < 12 ? 'AM' : 'PM'}`;
}

/**
 * How often each answer button was pressed over the range chosen, as Anki's Answer Buttons graph
 * splits them (`answerButtons`, src/core/stats.ts): a bar per group in the buttons' own colors,
 * each button's count under it.
 */
export function AnswerButtonsBox({ buttons }: { buttons: AnswerButtons }) {
  const c = useTheme();
  const fills = [c.again, c.hard, c.good, c.easy];
  const groups: [string, ButtonCounts][] = [['Learning', buttons.learning], ['Young', buttons.young], ['Mature', buttons.mature]];
  return (
    <StatSection title="Answer buttons">
      <View>
        {groups.map(([label, g], row) => {
          const p = percent({ passed: g.passed, total: g.total });
          return (
            <View
              key={label}
              accessible
              accessibilityLabel={`${label}: ${p === null ? '' : `${p}% remembered of ${g.total.toLocaleString()}. `}${g.total ? BUTTONS.map((b, i) => `${b} ${g.pressed[i].toLocaleString()}`).join(', ') : 'no answers'}`}
              style={{ gap: space.xs + 2, paddingBottom: space.m, ...(row ? { paddingTop: space.m, borderTopWidth: hairline, borderColor: c.border } : null) }}
            >
              {/* In large text the share goes under the name rather than squeezing it. */}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', columnGap: space.s }}>
                <Text style={{ ...type.headline, color: c.text, flexGrow: 1 }}>{label}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
                  <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] }}>{p === null ? 'No answers' : `${p}% remembered`}</Text>
                  {p === null ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>of {g.total.toLocaleString()}</Text>}
                </View>
              </View>
              <PartsBar parts={g.pressed.map((size, i) => ({ size, color: fills[i] }))} />
              <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
                {g.pressed.map((n, i) => <View key={i} style={{ flex: 1 }}><Swatch color={fills[i]} label={n.toLocaleString()} /></View>)}
              </View>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row' }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {BUTTONS.map((b, i) => <View key={b} style={{ flex: 1 }}><Swatch color={fills[i]} label={b} /></View>)}
      </View>
    </StatSection>
  );
}

/** Answers by the hour of the day over the range chosen (`answersByHour`), the study day's first hour on the left. */
export function HoursBox({ hours }: { hours: HourAnswers[] }) {
  const what = (h: HourAnswers) => {
    const p = percent(h);
    return `${h.total.toLocaleString()} ${h.total === 1 ? 'answer' : 'answers'}${p === null ? '' : `, ${p}% remembered`}`;
  };
  return (
    <StatSection title="By hour of the day">
      <Bars
        bars={hours.map((h) => ({ ...h, value: h.total }))}
        describe={(h) => [hourText(h.hour), what(h)]}
        first={hourText(hours[0].hour)} last={hourText(hours[hours.length - 1].hour)} peak="Busiest hour"
      />
      <Help>The study day starts at {hourText(hours[0].hour)}.</Help>
    </StatSection>
  );
}

/**
 * Anki's True Retention table (`trueRetention`): reviews not answered Again by period, young and
 * mature apart. WaniKani's items have no intervals, so for it only the All column shows.
 */
export function RetentionTable({ rows, splitByAge }: { rows: RetentionRow[]; splitByAge: boolean }) {
  const c = useTheme();
  const columns: [string, (r: RetentionRow) => Rate][] = splitByAge
    ? [['Young', (r) => r.young], ['Mature', (r) => r.mature], ['All', (r) => r.all]]
    : [['All', (r) => r.all]];
  return (
    <View>
      <View style={{ flexDirection: 'row', paddingBottom: space.xs }}>
        <View style={{ flex: 1.4 }} />
        {columns.map(([label]) => (
          <Text key={label} style={{ ...type.footnote, color: c.textSecondary, flex: 1, textAlign: 'right' }}>{label}</Text>
        ))}
      </View>
      {rows.map((r) => (
        <View
          key={r.label}
          accessible
          accessibilityLabel={`${r.label}: ${columns.map(([label, rate]) => `${label} ${rateText(rate(r))}`).join(', ')}`}
          style={{ flexDirection: 'row', alignItems: 'flex-start', paddingVertical: space.s - 2, borderTopWidth: hairline, borderColor: c.border }}
        >
          <Text style={{ ...type.body, color: c.text, flex: 1.4 }}>{r.label}</Text>
          {columns.map(([label, rate]) => {
            const v = rate(r);
            const p = percent(v);
            return (
              <View key={label} style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text style={{ ...type.body, color: p === null ? c.textSecondary : c.text, fontVariant: ['tabular-nums'] }}>{p === null ? '–' : `${p}%`}</Text>
                {p === null ? null : <Text style={{ ...type.caption, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>of {v.total.toLocaleString()}</Text>}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function rateText(r: Rate): string {
  const p = percent(r);
  return p === null ? 'no reviews' : `${p}% of ${r.total.toLocaleString()}`;
}
