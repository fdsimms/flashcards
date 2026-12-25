import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { cardHomeDeck } from '../../core/deckTree';
import { retrievability } from '../../core/order';
import { paramsForDeck } from '../../core/scheduler';
import type { Card, Note } from '../../core/types';
import { activeFocus, focusDrill, shiftWeek, studyWeekStart, weekKey } from '../../core/week';
import type { Language } from '../../reader/api';
import { KIND_NAMES, focusOffer, pointCard, topicsByMissed, weekLabel, type TestKind, type TestResult } from '../../tools/weeklyTest';
import { useApp } from '../AppContext';
import { CardStack } from '../CardPile';
import { Button, Meter, Screen, Section, SECTION_GAP, Text } from '../kit';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { hairline, space, type, usePaper, useTheme } from '../theme';
import { saveWeekFocus, useWeekState } from '../weekStorage';

/** A row of the breakdown: a name, right of asked, and a bar as long as the share right. */
function Bar({ label, right, asked }: { label: string; right: number; asked: number }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs, paddingVertical: space.s }}>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{label}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${right} of ${asked}`}</Text>
      </View>
      <Meter value={asked ? right / asked : 0} color={right === asked ? c.good : c.accent} label={`${label}: ${right} of ${asked} right`} />
    </View>
  );
}

/**
 * A weekly test's results: the score and the last test's on the card with the ways on from there, then how each kind of question and each grammar point went, the
 * point missed most with what its card expects, what was missed, and next week's
 * focus. `practice` is a retake, which isn't kept. Nothing here changes a card.
 */
export function WeeklyTestResults({ title, result, previous, practice, language, deck, notes, cards, onPracticeMissed, onRetake, onDone }: {
  title: string;
  result: TestResult;
  previous?: TestResult;
  practice: boolean;
  language: Language;
  deck: string | undefined;
  notes: readonly Note[];
  cards: readonly Card[];
  /** Missing for a result kept from earlier in the week, whose questions aren't kept. */
  onPracticeMissed?: () => void;
  onRetake: () => void;
  onDone: () => void;
}) {
  const c = usePaper();
  const router = useRouter();
  const { repo, reader } = useApp();
  const hour = reader.dayStartsAtHour;
  const topics = topicsByMissed(result);
  const focus = focusOffer(result);
  const thisWeek = studyWeekStart(new Date(), hour);
  const nextWeek = weekKey(shiftWeek(thisWeek, 1, hour));
  const weekState = useWeekState();
  const focusSet = !!focus && !!weekState && activeFocus(weekState.focuses, language, nextWeek)?.key === focus.key;

  // What the missed point's card expects: its chance of being remembered now.
  const pointId = focus?.key.slice('grammar:'.length);
  const found = pointId ? pointCard(notes, cards, language, pointId) : undefined;
  const [chance, setChance] = useState<number>();
  useEffect(() => {
    if (!found) return;
    let live = true;
    repo.listDeckParams().then((params) => {
      const weights = paramsForDeck(cardHomeDeck(found.card, found.note.deck), params)?.weights ?? [];
      const r = retrievability(found.card, new Date(), weights);
      if (live && r !== undefined) setChance(Math.round(r * 100));
    }, () => undefined);
    return () => { live = false; };
  }, [found?.card.id, repo]); // eslint-disable-line react-hooks/exhaustive-deps
  const drill = focus ? focusDrill(focus.key, language, deck) : null;

  const kinds = (Object.entries(result.byKind) as [TestKind, [number, number]][]);
  return (
    <Screen title={title} largeTitle={false} {...sheetFooter(c, <Button label="Done" onPress={onDone} />)}>
      <SheetScroll
        gap={SECTION_GAP}
        top={(
          <CardStack>
            <View style={{ gap: space.l }}>
              <View style={{ gap: space.xs }}>
                <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>{weekLabel(result.week)}</Text>
                <Text accessibilityRole="header" style={{ ...type.hero, color: c.text }}>{`${result.right} of ${result.asked} right`}</Text>
                {previous ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{`Last test: ${previous.right} of ${previous.asked}`}</Text> : null}
                {practice ? <Text style={{ ...type.subhead, color: c.textSecondary }}>For practice. Your first try this week is the one kept.</Text> : null}
              </View>
              <View style={{ gap: space.m }}>
                {result.missed.length && onPracticeMissed ? <Button label="Practice what I missed" onPress={onPracticeMissed} /> : null}
                <Button variant="secondary" label="Take it again for practice" onPress={onRetake} />
              </View>
            </View>
          </CardStack>
        )}
      >
        {kinds.length > 1 ? (
          <Section title="By kind of question">
            <View>{kinds.map(([kind, [right, asked]]) => <Bar key={kind} label={KIND_NAMES[kind]} right={right} asked={asked} />)}</View>
          </Section>
        ) : null}

        <Section title="By grammar point">
          <View>
            {topics.map((t) => (
              <View key={t.key}>
                <Bar label={t.label} right={t.right} asked={t.asked} />
                {focus && t.key === focus.key && chance !== undefined ? (
                  <View style={{ gap: space.s, paddingBottom: space.s, alignItems: 'flex-start' }}>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Your card for this point expects you to get it right ${chance}% of the time.`}</Text>
                    {drill ? <Button size="small" variant="secondary" label="Practice it now" onPress={() => router.push(drill)} /> : null}
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </Section>

        {result.missed.length ? (
          <Section title="Missed">
            <View>
              {result.missed.map((m, i) => (
                <View key={i} style={{ gap: 2, paddingVertical: space.m, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}>
                  <Text style={{ ...type.body, color: c.text }}>{m.shown}</Text>
                  <Text style={{ ...type.subhead, color: c.danger }}>{`You: ${m.given}`}</Text>
                  <Text style={{ ...type.subhead, color: c.goodInk }}>{`Answer: ${m.answer}`}</Text>
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        {focus ? (
          <Section title="Next week's focus">
            <View style={{ gap: space.s, alignItems: 'flex-start' }}>
              <Text style={{ ...type.body, color: c.text }}>{focus.label}</Text>
              {focusSet
                ? <Text style={{ ...type.subhead, color: c.textSecondary }}>Set as next week's focus</Text>
                : <Button size="small" variant="secondary" label="Make it next week's focus" onPress={() => void saveWeekFocus(repo, language, { key: focus.key, label: focus.label, week: nextWeek }, weekKey(thisWeek))} />}
            </View>
          </Section>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}
