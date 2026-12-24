import React from 'react';
import { View } from 'react-native';
import { JAPANESE_FONT } from '../core/script';
import { missedItems } from '../wanikani/session';
import { lowerGloss, primaryMeaning, readingGroups, type Subject } from '../wanikani/subjects';
import { Tag, Text } from './kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from './theme';
import { MISSED_ROW, MissedDivider, MissedList } from './MissedList';
import { RadicalImage, subjectColor } from './WaniKaniCard';

type Missed = ReturnType<typeof missedItems>[number];

/** The reading to show for an item: its first accepted one, none for a radical. */
function readingOf(subject: Subject): string {
  return readingGroups(subject)[0]?.readings[0] ?? '';
}

/** The item as a small card in its kind's color. A long word makes it wider, then wraps. */
function SmallCard({ subject }: { subject: Subject }) {
  const c = useTheme();
  const one = subject.characters?.length === 1;
  return (
    <View style={{ minWidth: MIN_TAP, maxWidth: 128, minHeight: MIN_TAP + space.xs, borderRadius: radius.s + 1, ...smooth, paddingHorizontal: space.s, paddingVertical: space.xs, alignItems: 'center', justifyContent: 'center', backgroundColor: subjectColor(c, subject.type) }}>
      {subject.characters
        ? <Text accessibilityLanguage="ja-JP" style={{ fontFamily: JAPANESE_FONT, fontSize: one ? 24 : 18, lineHeight: one ? 30 : 23, fontWeight: '500', color: c.onWk, textAlign: 'center' }}>{subject.characters}</Text>
        : subject.image ? <RadicalImage image={subject.image} size={28} quiet /> : null}
    </View>
  );
}

/** At a WaniKani session's end: the reviews answered wrong, with the meaning and reading and which one was missed. */
export function WaniKaniMissList({ missed, subjects }: { missed: Missed[]; subjects: Map<number, Subject> }) {
  const c = useTheme();
  const rows = missed.flatMap((m) => {
    const subject = subjects.get(m.subjectId);
    return subject ? [{ ...m, subject }] : [];
  });
  return (
    <MissedList
      rows={rows}
      row={(r, first) => {
        const meaning = lowerGloss(primaryMeaning(r.subject));
        const reading = readingOf(r.subject);
        const missedOn = [r.wrongMeaning ? 'meaning' : '', r.wrongReading ? 'reading' : ''].filter(Boolean).join(' and ');
        return (
          <View
            key={r.assignmentId}
            accessible
            accessibilityLabel={`${r.subject.characters ?? 'Radical'}, ${meaning}${reading ? `, ${reading}` : ''}, missed on ${missedOn}`}
            style={MISSED_ROW}
          >
            <MissedDivider first={first} />
            <SmallCard subject={r.subject} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={{ ...type.headline, color: c.text }}>{meaning}</Text>
              {reading ? <Text accessibilityLanguage="ja-JP" style={{ ...type.subhead, fontFamily: JAPANESE_FONT, color: c.textSecondary }}>{reading}</Text> : null}
            </View>
            <View style={{ alignItems: 'flex-end', gap: space.xs }}>
              {r.wrongMeaning ? <Tag text="Meaning" color={c.danger} fill={c.dangerFill} /> : null}
              {r.wrongReading ? <Tag text="Reading" color={c.danger} fill={c.dangerFill} /> : null}
            </View>
          </View>
        );
      }}
    />
  );
}
