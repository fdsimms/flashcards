import React from 'react';
import { Image, ScrollView, View } from 'react-native';
import { Help, Text } from '../kit';
import { radius, space, type, useTheme } from '../theme';

/** Watch's page while Hide text is on: an episode's artwork, title and show, or, under a video, why there's nothing to read. */
export function WatchHidden({ title, episode }: { title: string; episode: { artwork: string; show: string } | null }) {
  const c = useTheme();
  if (!episode) return <View style={{ padding: space.l, paddingTop: space.xl }}><Help>The text is hidden so you can listen first. Tap Hide text again to read along.</Help></View>;
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.s, padding: space.l }}>
      {episode.artwork ? <Image source={{ uri: episode.artwork }} accessibilityIgnoresInvertColors style={{ width: 168, height: 168, borderRadius: radius.xl, backgroundColor: c.fill }} /> : null}
      <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{title}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{episode.show}</Text>
    </ScrollView>
  );
}
