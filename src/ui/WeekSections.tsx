import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { durationText } from '../core/stats';
import { sourcesText, type cardWeek, type MissTheme } from '../core/week';
import { Form, Unread, useUnread } from './Ghost';
import { CheckRow, Group, Help, Meter, Section, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';

/** How many of the week's misses are listed. */
const MISSES_SHOWN = 5;
/** The room a time's name and its length each take beside its bar, at the text's normal size. */
const TIME_NAME = 84;
/** A time to stand in for one that's still loading. */
export const SAMPLE_MS = 45 * 60_000;
/** From this text size on, a time's bar goes under its name and length. */
const STACK_FROM = 1.35;

/** What was answered in the week, over the rest of the page. */
export function WeekAnswers({ week }: { week: ReturnType<typeof cardWeek> }) {
  const c = useTheme();
  return (
    <View>
      <Unread>
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{`${week.started} new ${week.started === 1 ? 'word' : 'words'} started`}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{`${week.reviews} ${week.reviews === 1 ? 'review' : 'reviews'}`}</Text>
      </Unread>
    </View>
  );
}

/** Time on cards, reading, listening and speaking, each bar against the longest. */
export function WeekTime({ times, note, waiting }: { times: { label: string; ms: number }[]; /** Why some are missing. */ note: string | null; /** The server's times are on their way: their names, shown with the times still gray. */ waiting: readonly string[] }) {
  const longest = Math.max(1, ...times.map((t) => t.ms));
  return (
    <Section title="Time">
      <View style={{ gap: space.m }}>
        {times.map((t) => <TimeRow key={t.label} {...t} longest={longest} />)}
        {waiting.length ? <Form loading gap={space.m}>{waiting.map((label) => <TimeRow key={label} label={label} ms={SAMPLE_MS} longest={SAMPLE_MS} />)}</Form> : null}
      </View>
      {note ? <Help>{note}</Help> : null}
    </Section>
  );
}

function TimeRow({ label, ms, longest }: { label: string; ms: number; longest: number }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FROM;
  // The bar has no track, but while its length isn't known the track is what shows.
  const track = useUnread() ? undefined : 'transparent';
  const bar = <Meter value={ms / longest} color={c.chart} track={track} label={`${label}: ${durationText(ms)}`} style={{ height: 10, ...(stacked ? null : { flex: 1 }) }} />;
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ ...type.callout, color: c.text, minWidth: stacked ? undefined : TIME_NAME * fontScale }}>{label}</Text>
        {stacked ? null : bar}
        <Unread><Text style={{ ...type.callout, fontWeight: '600', color: c.text, textAlign: 'right', minWidth: stacked ? undefined : TIME_NAME * fontScale, fontVariant: ['tabular-nums'] }}>{durationText(ms)}</Text></Unread>
      </View>
      {stacked ? bar : null}
    </View>
  );
}

/** What was missed most in the week, and where. */
export function WeekMisses({ themes, server }: { themes: readonly MissTheme[]; /** Whether Read & Listen's misses are in it. */ server: boolean }) {
  const c = useTheme();
  return (
    <Section title="Missed most">
      {themes.length ? (
        <View>
          <Unread>
          {themes.slice(0, MISSES_SHOWN).map((t, i) => (
            <View key={t.key} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, ...(i ? { borderTopWidth: hairline, borderColor: c.border } : null) }}>
              <View style={{ flex: 1 }}>
                <Text style={{ ...type.headline, color: c.text }}>{t.label}</Text>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>{startOfLine(sourcesText(t.sources))}</Text>
              </View>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>
                <Text style={{ ...type.sheetTitle, color: c.text, fontVariant: ['tabular-nums'] }}>{t.count}</Text>{t.count === 1 ? '  miss' : '  misses'}
              </Text>
            </View>
          ))}
          </Unread>
        </View>
      ) : <Text style={{ ...type.subhead, color: c.textSecondary }}>Nothing marked as missed this week.</Text>}
      <Help>{server ? 'From the reasons you gave on Again, forms practice, grammar drills, your journal, Situations, Sentences, One-minute talk and Replying cards.' : 'From the reasons you gave on Again and from forms practice.'}</Help>
    </Section>
  );
}

const startOfLine = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** The week's focus to choose, which Today's plan then offers first. */
export function WeekFocus({ choices, chosen, onChoose }: { choices: readonly MissTheme[]; /** The focus's key; null with none. */ chosen: string | null; onChoose: (key: string | null, label: string) => void }) {
  const c = useTheme();
  return (
    <Section title="Focus for this week">
      {choices.length ? (
        <Group>
          <Unread>
            {choices.map((t, i) => <CheckRow key={t.key} first={i === 0} label={t.label} hint={i === 0 ? 'Suggested: missed most' : undefined} selected={chosen === t.key} onPress={() => onChoose(t.key, t.label)} />)}
          </Unread>
          <CheckRow label="No focus" selected={chosen === null} onPress={() => onChoose(null, '')} />
        </Group>
      ) : <Text style={{ ...type.subhead, color: c.textSecondary }}>Nothing missed this week has a drill to focus on.</Text>}
      <Help>{"Today's plan offers the focus's drill first each day this week. It changes what's offered, never a card's schedule."}</Help>
    </Section>
  );
}
