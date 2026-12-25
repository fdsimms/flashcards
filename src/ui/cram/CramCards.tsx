import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { studyDayKey } from '../../core/day';
import type { NoteStore } from '../../anki/noteService';
import { dayName, daysUntil, isAskingHowItWent, isDismissedToday, isRunning, type Cram } from '../../core/cram';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { useApp } from '../AppContext';
import { Card, CloseButton, Icon, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { saveCram, useCollection, useCramClock, useCrams } from '../useCrams';
import { cramStepNow } from './cramStepNow';
import { CramNext, CramNextSkeleton } from './CramNext';
import { useCramIntroduced } from './useCramIntroduced';

/**
 * Today's cards for crams (src/core/cram.ts), under the day's count: one for each running cram, and
 * once a cram's day is over, one asking which words were used. Each shows the cram's Next card
 * (`CramNext`), the same one its page leads with, so the two never disagree. A tap on its title opens
 * the cram (with the cram's date and a chevron, except on the lesson's day). Each has an X that hides it for the rest of the study day (`dismissedOn`). Nothing shows
 * without one. A cram whose step is an item of Today's plan (`exceptId`) has no card: the plan is
 * where it's done from, and this card is for crams in another language, or with the plan off.
 */
export function CramCards({ repo, exceptId }: { repo: NoteStore; exceptId?: string }) {
  const { crams } = useCrams(repo);
  const { now, dayStartsAtHour: H } = useCramClock(repo);
  const shown = crams.filter((c) => c.id !== exceptId && (isRunning(c, now, H) || isAskingHowItWent(c, now, H)) && !isDismissedToday(c, now, H));
  if (!shown.length) return null;
  return <>{shown.map((c) => <CramCard key={c.id} repo={repo} cram={c} now={now} dayStartsAtHour={H} />)}</>;
}

function CramCard({ repo, cram, now, dayStartsAtHour: H }: { repo: NoteStore; cram: Cram; now: Date; dayStartsAtHour: number }) {
  const c = useTheme();
  const router = useRouter();
  const { reader } = useApp();
  const collection = useCollection(repo);
  const dismiss = () => { saveCram(repo, { ...cram, dismissedOn: studyDayKey(now, H) }).catch(() => undefined); };
  const open = () => { haptic.tap(); router.push({ pathname: '/cram', params: { id: cram.id } }); };
  const introduced = useCramIntroduced(repo, collection.cards, now, H);
  const { step, words: notes, language: known, starting } = useMemo(
    () => cramStepNow(cram, collection.notes, collection.cards, introduced, reader.api, { now, dayStartsAtHour: H }),
    [cram, collection.notes, collection.cards, introduced, reader.api, now, H],
  );
  const language = collection.loaded ? known : undefined;
  // On the lesson's day the headline already says "Lesson today", so the date and chevron would only repeat it.
  const onLessonDay = daysUntil(cram, now, H) === 0;
  return (
    <Card style={{ borderColor: c.accent }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <HoverPressable onPress={open} accessibilityRole="button" accessibilityLabel={`Cram for "${cram.name}", ${dayName(cram, now, H)}. Opens the cram.`} style={({ pressed }) => ({ flex: 1, gap: space.xs, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
            <Text style={{ ...type.footnote, color: c.textSecondary, flex: 1 }}>{`Cram for "${cram.name}"`}</Text>
            {onLessonDay ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>{dayName(cram, now, H)}</Text>}
            {onLessonDay ? null : <Icon name="chevron.right" size={13} color={c.textTertiary} weight="semibold" />}
          </View>
        </HoverPressable>
        <CloseButton label={`Dismiss "${cram.name}" until tomorrow`} onPress={dismiss} style={{ marginTop: -space.s, marginRight: -space.s }} />
      </View>
      {collection.loaded ? <CramNext repo={repo} api={reader.api} cram={cram} notes={notes} language={language} step={step} dayStartsAtHour={H} startDeck={starting.deck} onPage={false} /> : <Ghost style={{ gap: space.m }}><CramNextSkeleton onPage={false} /></Ghost>}
    </Card>
  );
}
