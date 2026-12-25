import React from 'react';
import { ScrollView, View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import { Form, Unread } from '../Ghost';
import { Button, Field, Help, Screen, Select, Text } from '../kit';
import { hairline, MIN_TAP, radius, readable, smooth, space, type, useTheme } from '../theme';

/** Your own text, a video or a podcast until the language it starts in is known: the page each opens as (ReadOwnText, ReadVideo, ReadPodcast). */
export function ReadWriteSkeleton({ kind, toolbar }: { kind: 'own' | 'video' | 'podcast'; toolbar: React.ReactNode }) {
  const c = useTheme();
  const about = <Unread><Help>{ghostWords(kind === 'video' ? 240 : 170)}</Help></Unread>;
  return (
    <Screen
      title={{ own: 'Your own text', video: 'A video', podcast: 'A podcast' }[kind]}
      largeTitle={false}
      toolbar={toolbar}
      footer={<Form loading gap={0} quiet><Button label={kind === 'podcast' ? 'Search' : 'Check'} onPress={nothing} /></Form>}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m }}>
        <Form loading gap={space.m}>
          {kind === 'podcast' ? null : about}
          <Select label="Language" options={[]} value={ghostWords(10)} onChange={nothing} />
          <Field label={{ own: 'Title (optional)', video: 'Link', podcast: 'Find a show' }[kind]} value={ghostWords(24)} />
          {kind === 'podcast' ? about : null}
          {kind === 'own' ? (
            <View style={{ gap: space.xs }}>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>Text</Text>
              <View style={{ minHeight: MIN_TAP * 4, backgroundColor: c.surface, borderRadius: radius.m, ...smooth, borderWidth: hairline, borderColor: c.border }} />
            </View>
          ) : null}
        </Form>
      </ScrollView>
    </Screen>
  );
}
