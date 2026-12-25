import React, { useEffect, useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { problemText } from '../wanikani/api';
import { answerSummary, comingUp, STAGE_GROUPS, startedTotal, type LevelProgress } from '../wanikani/stats';
import { CardStack } from './CardPile';
import { Divider, Group, Help, Loading, Meter, NavRow, Screen, SECTION_GAP, Text } from './kit';
import { HalfRound } from './shapes';
import { SheetScroll } from './SheetScroll';
import { StatFigures, StatSection } from './StatsPieces';
import type { WaniKaniState } from './useWaniKani';
import { stageColors } from './WaniKaniStageBar';
import { hairline, space, type, usePaper } from './theme';

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const CHART_HEIGHT = 64;
/** Room for the longest stage's name (Enlightened) and for a count in the thousands, at the text's normal size, so the bars line up. */
const NAME_WIDTH = 96;
const COUNT_WIDTH = 44;

/**
 * WaniKani's progress, opened from its row's menu: the level and how far the next one is, items by
 * stage, the reviews coming up over the next day, and the answers given in Franki. The numbers come
 * from src/wanikani/stats.ts; the screen shows what was last read (kept offline) and reads again
 * when it opens. Answers over time are on Stats, under WaniKani.
 */
export function WaniKaniStats({ wanikani, onStats }: { wanikani: WaniKaniState; onStats: () => void }) {
  const c = usePaper();
  const { fontScale } = useWindowDimensions();
  const { stats, user, refreshStats } = wanikani;
  useEffect(() => { refreshStats(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const answers = useMemo(() => answerSummary(wanikani.log, new Date(), wanikani.dayStartsAtHour), [wanikani.log, wanikani.dayStartsAtHour]);

  if (!stats) {
    return (
      <Screen title="WaniKani">
        <Loading error={wanikani.problem ? problemText(wanikani.problem) : null} onRetry={refreshStats} />
      </Screen>
    );
  }
  const colors = stageColors(c);
  const biggest = Math.max(1, ...STAGE_GROUPS.map((g) => stats.stages[g.key]));
  const peak = Math.max(1, ...stats.forecast);
  const level = user?.level ?? stats.level;

  return (
    <Screen title="WaniKani">
      <SheetScroll
        gap={SECTION_GAP}
        top={(
          <CardStack>
            <View style={{ gap: space.s }}>
              <Text style={{ ...type.title, color: c.text }}>Level {level}</Text>
              {stats.progress && stats.progress.level === level ? (
                <>
                  <Meter value={stats.progress.kanjiPassed / stats.progress.needed} color={colors.guru} label={`${stats.progress.kanjiPassed} of ${stats.progress.needed} kanji needed at Guru`} />
                  <Help>{levelHelp(stats.progress)}</Help>
                </>
              ) : level >= 60 ? <Help>This is WaniKani's last level.</Help> : null}
            </View>
          </CardStack>
        )}
      >
        <StatSection title="Items by stage">
          <View>
            {STAGE_GROUPS.map((g, i) => (
              <View key={g.key} accessible accessibilityLabel={`${g.label}: ${stats.stages[g.key]}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s + 2 }}>
                {i ? <Divider inset={0} end={0} /> : null}
                <Text style={{ ...type.body, color: c.text, width: NAME_WIDTH * fontScale }}>{g.label}</Text>
                <Meter value={stats.stages[g.key] / biggest} color={colors[g.key]} style={{ flex: 1 }} />
                <Text style={{ ...type.body, fontWeight: '600', color: c.text, minWidth: COUNT_WIDTH * fontScale, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{stats.stages[g.key].toLocaleString()}</Text>
              </View>
            ))}
          </View>
          <Help>You've started {plural(startedTotal(stats.stages), 'item', 'items')}.</Help>
        </StatSection>

        <StatSection title="Reviews coming up">
          <View style={{ gap: space.xs }}>
            <View accessible accessibilityLabel={`Reviews per hour over the next day: ${stats.forecast.join(', ')}`} style={{ flexDirection: 'row', alignItems: 'flex-end', height: CHART_HEIGHT, gap: 2, borderBottomWidth: hairline, borderColor: c.border }}>
              {stats.forecast.map((n, i) => (
                <HalfRound key={i} side="top" round={3} color={c.chart} style={{ flex: 1, height: n ? Math.max(2, (n / peak) * CHART_HEIGHT) : 0 }} />
              ))}
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>Now</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>In 24 hours</Text>
            </View>
          </View>
          <View>
            <Help>{plural(stats.forecast[0], 'review is', 'reviews are')} up now.</Help>
            <Help>{plural(comingUp(stats.forecast), 'more comes', 'more come')} in the next 24 hours.</Help>
          </View>
        </StatSection>

        <StatSection title="Answered in Franki">
          <StatFigures
            columns={2}
            figures={[
              { value: answers.reviewsToday.toLocaleString(), label: answers.reviewsToday === 1 ? 'review today' : 'reviews today' },
              { value: answers.lessonsToday.toLocaleString(), label: answers.lessonsToday === 1 ? 'lesson today' : 'lessons today' },
              { value: answers.rightFirstTimeWeek === null ? 'None yet' : `${answers.rightFirstTimeWeek}%`, label: 'right first time, 7 days' },
              { value: answers.reviewsWeek.toLocaleString(), label: 'reviews, 7 days' },
            ]}
          />
          <Help>Answers from wanikani.com don't show here.</Help>
        </StatSection>

        <Group>
          <NavRow first icon={{ name: 'chart.bar' }} label="More in Stats" detail="Answers by day, a year's calendar" onPress={onStats} />
        </Group>
        <View>
          <Help>Read {new Date(stats.savedAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}.</Help>
          {wanikani.offline ? <Help>Offline, so this may be out of date.</Help> : null}
        </View>
      </SheetScroll>
    </Screen>
  );
}

function levelHelp(p: LevelProgress): string {
  const have = `${p.kanjiPassed} of ${p.kanjiTotal} kanji are at Guru.`;
  return p.remaining === 0 ? `${have} That's enough for level ${p.level + 1}.` : `${have} ${p.remaining} more to reach level ${p.level + 1}.`;
}

