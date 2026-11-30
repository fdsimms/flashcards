import { useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { Text, View } from 'react-native';
import { studyDayKey } from '../../core/day';
import type { NoteStore } from '../../anki/noteService';
import { cramLanguageOf, cramNextStep, cramNotes, cramStarting, dayName, isAwaitingFinish, isDismissedToday, isRunning, type Cram } from '../../core/cram';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { useApp } from '../AppContext';
import { Card, CloseButton, Icon } from '../kit';
import { space, type, useTheme } from '../theme';
import { saveCram, useCollection, useCramClock, useCrams } from '../useCrams';
import { canListen } from './CramListen';
import { CramNext } from './CramNext';
import { useCramIntroduced } from './useCramIntroduced';

/**
 * Today's cards for crams (src/core/cram.ts), under the day's count: one for each running cram, and
 * once a cram's day is over, one asking which words were used. Each shows the cram's Next card
 * (`CramNext`), the same one its page leads with, so the two never disagree. A tap on its title opens
 * the cram. Each has an X that hides it for the rest of the study day (`dismissedOn`). Nothing shows
 * without one.
 */
export function CramCards({ repo }: { repo: NoteStore }) {
  const { crams } = useCrams(repo);
  const { now, dayStartsAtHour: H } = useCramClock(repo);
  const shown = crams.filter((c) => (isRunning(c, now, H) || isAwaitingFinish(c, now, H)) && !isDismissedToday(c, now, H));
  if (!shown.length) return null;
  return <>{shown.map((c) => <CramCard key={c.id} repo={repo} cram={c} now={now} dayStartsAtHour={H} />)}</>;
}

function CramCard({ repo, cram, now, dayStartsAtHour: H }: { repo: NoteStore; cram: Cram; now: Date; dayStartsAtHour: number }) {
  const c = useTheme();
  const router = useRouter();
  const { reader } = useApp();
  const collection = useCollection(repo);
  const notes = useMemo(() => cramNotes(cram, collection.notes), [cram, collection.notes]);
  const dismiss = () => { saveCram(repo, { ...cram, dismissedOn: studyDayKey(now, H) }).catch(() => undefined); };
  const open = () => { haptic.tap(); router.push({ pathname: '/cram', params: { id: cram.id } }); };
  const language = collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const introduced = useCramIntroduced(repo, collection.cards, now, H);
  const starting = cramStarting(cram, collection.notes, collection.cards, introduced, { now, dayStartsAtHour: H });
  const step = cramNextStep(cram, notes.map((n) => n.id), now, H, { canListen: canListen(reader.api, cram, notes, language, { now, dayStartsAtHour: H }), canRehearse: !!reader.api && !!language, newToStart: starting.offered });
  return (
    <Card style={{ borderColor: c.accent }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <HoverPressable onPress={open} accessibilityRole="button" accessibilityLabel={`Cram for ${cram.name}, ${dayName(cram, now, H)}. Opens the cram.`} style={({ pressed }) => ({ flex: 1, gap: space.xs, opacity: pressed ? 0.6 : 1 })}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
            <Text style={{ ...type.footnote, color: c.textSecondary, flex: 1 }}>{`Cram for ${cram.name}`}</Text>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{dayName(cram, now, H)}</Text>
            <Icon name="chevron.right" size={13} color={c.textTertiary} weight="semibold" />
          </View>
        </HoverPressable>
        <CloseButton label={`Dismiss ${cram.name} until tomorrow`} onPress={dismiss} style={{ marginTop: -space.s, marginRight: -space.s }} />
      </View>
      {collection.loaded ? <CramNext repo={repo} api={reader.api} cram={cram} notes={notes} language={language} step={step} dayStartsAtHour={H} startDeck={starting.deck} onPage={false} /> : null}
    </Card>
  );
}
