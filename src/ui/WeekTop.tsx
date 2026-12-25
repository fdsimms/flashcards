import React from 'react';
import { View } from 'react-native';
import { keptShare, WEEK_DAYS, weekRange, type cardWeek } from '../core/week';
import { CardStack } from './CardPile';
import { Figure } from './Figure';
import { Form, Unread } from './Ghost';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from './theme';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Which week and language Your week shows, with the weeks on either side a tap away. */
export function WeekSwitch({ start, language, latest, onBefore, onAfter }: {
  /** The week's first day; undefined while the first one loads. */
  start: Date | undefined;
  /** The language's name; null when nothing was studied that week. */
  language: string | null;
  /** It's the week just finished, so there's none after it. */
  latest: boolean;
  onBefore: () => void;
  onAfter: () => void;
}) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, marginHorizontal: -space.s }}>
      <Arrow icon="chevron.left" label="The week before" onPress={onBefore} />
      <View accessible style={{ flex: 1, alignItems: 'center' }}>
        <Form loading={!start} gap={0}>
          <Unread>
            <Text style={{ ...type.sheetTitle, color: c.text, textAlign: 'center' }}>{weekRange(start ?? new Date())}</Text>
            {!start || language ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{language ?? 'Spanish'}</Text> : null}
          </Unread>
        </Form>
      </View>
      <Arrow icon="chevron.right" label="The week after" disabled={latest} onPress={onAfter} />
    </View>
  );
}

function Arrow({ icon, label, disabled = false, onPress }: { icon: 'chevron.left' | 'chevron.right'; label: string; disabled?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.select(); onPress(); }}
      disabled={disabled}
      restOpacity={disabled ? 0.35 : 1}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={icon} size={18} color={c.text} weight="semibold" />
    </Tappable>
  );
}

/** The week's words and the days studied in it, on the card at the top. */
export function WeekCardStack({ week, target }: { week: ReturnType<typeof cardWeek>; /** The deck's desired retention, to read what was kept against. */ target: number | undefined }) {
  return <CardStack><WeekFigures week={week} target={target} /></CardStack>;
}

function WeekFigures({ week, target }: React.ComponentProps<typeof WeekCardStack>) {
  const c = useTheme();
  const kept = keptShare(week);
  return (
    <View style={{ gap: space.l }}>
      <View style={{ flexDirection: 'row', gap: space.l }}>
        <Figure large style={{ flex: 1 }} value={week.learned} label="learned (reached a week)" color={week.learned ? c.countDue : undefined} />
        {/* Its words say the deck's own aim, so they wait too. */}
        <Unread><Figure large style={{ flex: 1 }} value={kept === null ? '–' : `${Math.round(kept * 100)}%`} label={target ? `kept (aim ${Math.round(target * 100)}%)` : 'kept (reviews passed)'} /></Unread>
      </View>
      <View accessible accessibilityLabel={`Studied ${week.days.filter((n) => n > 0).length} of ${WEEK_DAYS} days`} style={{ flexDirection: 'row' }}>
        {week.days.map((n, i) => <Day key={i} letter={LETTERS[i]} studied={n > 0} />)}
      </View>
    </View>
  );
}

function Day({ letter, studied }: { letter: string; studied: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: space.xs }}>
      <View style={{ width: 30, height: 36, borderRadius: radius.s, ...smooth, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: studied ? c.good : c.controlEdge, backgroundColor: studied ? c.good : undefined }}>
        {studied ? <Icon name="checkmark" size={15} color={c.onRating} weight="bold" /> : null}
      </View>
      <Text style={{ ...type.footnote, fontWeight: '600', color: c.text }}>{letter}</Text>
    </View>
  );
}
