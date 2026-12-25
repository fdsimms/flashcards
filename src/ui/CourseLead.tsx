import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { hasThai } from '../core/script';
import type { CourseProgress } from '../tools/courses';
import { startedWords, type UnitLead } from '../tools/unitStory';
import { useApp } from './AppContext';
import { Button, Icon, Text } from './kit';
import { BookShape, CoverFace, useCoverColor } from './reader/Cover';
import type { ReaderSource } from './reader/Reader';
import { space, type, useTheme } from './theme';
import { useOpenOnce } from './useOpenOnce';

const BOOK = { width: 104, height: 140 };
/** The story's name on the book. It's small here, so it starts smaller than on the shelf. */
const TITLE_SIZES = [17, 15, 13] as const;

/**
 * What a unit's card leads with (unitStory.ts, `unitLead`): the story's book beside what the unit teaches you to do,
 * then its one thing to do next, the episode to read or the sentences that finish the check.
 */
export function CourseLead({ course, unit, lead }: { course: CourseProgress; unit: CourseProgress['units'][number]; lead: UnitLead }) {
  const c = useTheme();
  const { book, button } = lead;
  const go = useOpenLead(course, unit, lead);
  return (
    <View style={{ gap: space.l, paddingTop: space.xs }}>
      <View style={{ flexDirection: 'row', gap: space.l + space.xs, alignItems: 'flex-start' }}>
        {book ? <Book {...book} /> : null}
        <View style={{ flex: 1, gap: space.s }}>
          <View style={{ gap: 2 }}>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>By the end you can</Text>
            <Text style={{ ...type.body, color: c.text }}>{unit.unit.goal}</Text>
          </View>
          {lead.read ? (
            <View accessible accessibilityLabel="Read" style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              <Icon name="checkmark" size={13} color={c.goodInk} weight="semibold" />
              <Text style={{ ...type.footnote, fontWeight: '600', color: c.goodInk }}>Read</Text>
            </View>
          ) : null}
          {lead.line ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{lead.line}</Text> : null}
        </View>
      </View>
      {button ? <Button label={button.label} onPress={go} /> : null}
    </View>
  );
}

/** The story's book, only to look at: the button under it is what opens the episode. */
function Book({ story, name, episode }: NonNullable<UnitLead['book']>) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={`${name}. Episode ${episode}`}>
      <BookShape color={useCoverColor(`story:${story}`)} style={{ width: BOOK.width, minHeight: BOOK.height }}>
        <CoverFace width={BOOK.width} sizes={hasThai(name) ? TITLE_SIZES.slice(0, 2) : TITLE_SIZES} title={name} length={`Episode ${episode}`} />
      </BookShape>
    </View>
  );
}

/** Opens what the lead's button names, once a visit. */
function useOpenLead(course: CourseProgress, unit: CourseProgress['units'][number], { book, button }: UnitLead) {
  const router = useRouter();
  const { reader } = useApp();
  const { language } = course;
  const read = (source: ReaderSource) => router.push({ pathname: '/reader', params: { source: JSON.stringify(source) } });
  return useOpenOnce(() => {
    switch (button?.opens) {
      case 'episode':
        // Read moves to the course's language, as it does from Today's plan, so the shelf the episode closes onto is its own.
        reader.api?.updateSettings({ language }).then(reader.setSettings, () => undefined);
        return read({ kind: 'shelf', textId: button.text, order: [button.text] });
      case 'text': return read({ kind: 'unit', language, unit: unit.unit.id, scene: unit.unit.scene, words: startedWords(unit) });
      case 'say': return router.push({ pathname: '/unit-check', params: { language, unit: unit.unit.id, part: 'say' } });
      case 'story': return book && router.push({ pathname: '/read-story', params: { story: String(book.story) } });
    }
  });
}
