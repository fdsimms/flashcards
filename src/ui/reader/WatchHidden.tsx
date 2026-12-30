import React from 'react';
import { Image, ScrollView, View } from 'react-native';
import { Help, Text } from '../kit';
import { radius, space, type, useTheme } from '../theme';

/** Watch's page while Hide text is on: an episode's artwork, title and show, or, under a video, why there's nothing to read. */
export function WatchHidden({ title, episode, children }: { title: string; episode: { artwork: string; show: string } | null; /** What follows: Finished, which is otherwise at the transcript's end. */ children?: React.ReactNode }) {
  const c = useTheme();
  if (!episode) return <View style={{ padding: space.l, paddingTop: space.xl, gap: space.l }}><Help>The text is hidden so you can listen first. Tap Hide again to read along.</Help>{children}</View>;
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: space.s, padding: space.l }}>
      {episode.artwork ? <Image source={{ uri: episode.artwork }} accessibilityIgnoresInvertColors style={{ width: 168, height: 168, borderRadius: radius.xl, backgroundColor: c.fill }} /> : null}
      <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{title}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{episode.show}</Text>
      {children ? <View style={{ alignSelf: 'stretch', paddingTop: space.l }}>{children}</View> : null}
    </ScrollView>
  );
}
