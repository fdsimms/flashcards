import React from 'react';
import { ScrollView, View } from 'react-native';
import { ghostWords, nothing } from '../core/ghost';
import { Form, Real, Unread } from './Ghost';
import { Chip, SECTION_GAP, Text } from './kit';
import { SheetScroll } from './SheetScroll';
import { Bars } from './StatsBars';
import { PartsBar, StatFigures, StatSection, Swatch } from './StatsPieces';
import { hairline, space, type, useTheme } from './theme';

/** A month of days, uneven as a real one is. */
const sampleMonth = (days: number) => Array.from({ length: days }, (_, i) => ({ value: 40 + 60 * Math.abs(Math.sin(i * 2.1)) + 20 * Math.sin(i / 4) }));

/** Stats while it loads, as far as a phone shows: today's figures on the table, the words known, and the first two charts. */
export function StatsSkeleton({ days, today }: { days: number; /** Today's four figures. */ today: React.ReactNode }) {
  const c = useTheme();
  return (
    <SheetScroll
      gap={SECTION_GAP}
      top={(
        <Form loading gap={space.m}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.l }} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l }}>
            <Real><Chip label="All decks" selected onPress={nothing} /></Real>
            <Unread>{[7, 5, 8, 6].map((n, i) => <Chip key={i} label={ghostWords(n)} onPress={nothing} />)}</Unread>
          </ScrollView>
          {today}
        </Form>
      )}
    >
      <Form loading gap={SECTION_GAP}>
        <StatSection title="Words you know">
          <View>
            {[6, 7, 5].map((n, i) => (
              <View key={n} style={{ gap: space.xs + 2, paddingBottom: space.m, ...(i ? { paddingTop: space.m, borderTopWidth: hairline, borderColor: c.border } : null) }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: space.m }}>
                  <Unread>
                    <Text style={{ ...type.headline, color: c.text, flexShrink: 1 }}>{ghostWords(n)}</Text>
                    <Text style={{ ...type.headline, color: c.text }}>about 1,200</Text>
                  </Unread>
                </View>
                <PartsBar parts={[]} />
                <Unread><Swatch color={c.chart} count={820} label={ghostWords(26)} /></Unread>
              </View>
            ))}
          </View>
        </StatSection>
        <StatSection title={`Due in the next ${days} days`}>
          <Bars bars={sampleMonth(days)} describe={() => ['Today', '100 cards due']} first="Today" last={`In ${days - 1} days`} />
          <StatFigures figures={[{ value: '120', label: 'tomorrow' }, { value: '100', label: 'a day' }]} />
        </StatSection>
        <StatSection title={`Answers in the last ${days} days`}>
          <Bars bars={sampleMonth(days)} describe={() => ['Today', '100 answers, 25 min']} first={`${days - 1} days ago`} last="Today" />
          <StatFigures figures={[{ value: `26 of ${days}`, label: 'days studied' }, { value: '3,000', label: 'answers' }, { value: '12 h 25 min', label: 'studying' }]} />
        </StatSection>
      </Form>
    </SheetScroll>
  );
}
