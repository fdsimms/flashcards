import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { Image, useWindowDimensions, View } from 'react-native';
import { Block, Real } from '../Ghost';
import { Icon, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';
import { useCoverColor } from './Cover';

/** Each page's picture: a show's artwork, the same small on one of its episodes, a channel's round one, and a playlist's first video. */
const PICTURES = {
  show: { width: 112, height: 112, corner: radius.xl, icon: 'mic.fill' },
  episode: { width: 64, height: 64, corner: radius.m, icon: 'mic.fill' },
  channel: { width: 76, height: 76, corner: radius.pill, icon: 'play.rectangle.fill' },
  playlist: { width: 148, height: 84, corner: radius.m, icon: 'play.rectangle.fill' },
} as const satisfies Record<string, { width: number; height: number; corner: number; icon: SFSymbol }>;
/** The least room the name gets beside its picture, at the text's normal size. With less it goes under it. */
const NAME_ROOM = 130;

/**
 * What a show's, an episode's, a channel's or a playlist's page is about, on the table over its card: its picture,
 * its name and a line for each fact. `of` picks the picture's color while it isn't there (`showColor` for a show).
 */
export function MediaHeader({ kind, of, uri, title, lines = [], known }: {
  kind: keyof typeof PICTURES;
  of: string;
  uri: string | undefined;
  title: string;
  lines?: readonly (string | null | undefined)[];
  /** For a skeleton: all of it but the last line is known already, so it's drawn as it is. */
  known?: boolean;
}) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const { width, height, corner, icon } = PICTURES[kind];
  const color = useCoverColor(of);
  const Known = known ? Real : React.Fragment;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.l, paddingHorizontal: space.xs }}>
      <Known><Block accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width, height, borderRadius: corner, ...smooth, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color }}>
        {uri ? <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width, height }} /> : <Icon name={icon} size={Math.round(height / 3)} color={c.onRating} />}
      </Block></Known>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: NAME_ROOM * fontScale, gap: 2 }}>
        <Known><Text accessibilityRole={kind === 'episode' ? undefined : 'header'} style={{ ...(kind === 'episode' ? type.headline : type.heroLong), color: c.text }}>{title}</Text></Known>
        {lines.map((line, i) => {
          const Line = i < lines.length - 1 ? Known : React.Fragment;
          return line ? <Line key={line}><Text style={{ ...type.subhead, color: c.textSecondary }}>{line}</Text></Line> : null;
        })}
      </View>
    </View>
  );
}
