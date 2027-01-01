import React from 'react';
import { View } from 'react-native';
import type { TableNote } from '../../reader/picture/orders';
import { Text } from '../kit';
import { hairline, space, type, useTheme } from '../theme';
import { Said } from './PictureResultParts';
import { ThingPicture } from './PictureView';
import type { LineLook } from './SituationLineResult';

/** How it went at the bar: what was ordered and what it came to, a dish brought wrong with how to have said so (`instead`), and what was remembered of the stranger. */
export function BarOrders({ notes, instead, ...line }: Pick<LineLook, 'language' | 'look' | 'lang' | 'voice'> & { notes: readonly TableNote[]; instead: string }) {
  const c = useTheme();
  if (!notes.length) return null;
  return (
    <View style={{ gap: space.m }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>Ordering</Text>
      {notes.map(({ foods, title, said, couldSay }, i) => (
        <View key={title} style={{ gap: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border, paddingTop: i ? space.m : 0 }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{foods.map((food) => <ThingPicture key={food} thing={{ food }} />)}</View>
          <View style={{ gap: space.xs }}>
            <Text style={{ ...type.body, color: c.text }}>{title}</Text>
            {said ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{said}</Text> : null}
          </View>
          {couldSay ? (
            <View style={{ gap: space.xs }}>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>You could have said</Text>
              {instead ? <Said line={instead} english={couldSay} {...line} /> : <Text style={{ ...type.subhead, color: c.text }}>{couldSay}</Text>}
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}
