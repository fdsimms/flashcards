import React from 'react';
import { View } from 'react-native';
import type { AskedLine } from '../core/cardParts';
import { Icon, Text } from './kit';
import { NoteIcon } from './NoteIcon';
import { Reveal } from './motion';
import { space, type, useTheme } from './theme';

/** The question once it's answered (`askedLine`): small, on one line where it fits, so the word starts at the top of the card. */
export function AskedAgain({ asked }: { asked: AskedLine }) {
  const c = useTheme();
  const small = { ...type.subhead, color: c.textSecondary, textAlign: 'center' } as const;
  return (
    <Reveal rise={0} style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: asked.icon ? space.s : space.l, rowGap: space.xs }}>
        {asked.pictures?.map((picture, k) => <NoteIcon key={k} picture={picture} label="Picture of the word" size="small" />)}
        {asked.icon ? <Icon name={asked.icon} size={15} color={c.textSecondary} /> : null}
        {asked.lines.map((line, i) => <Text key={i} style={small}>{line}</Text>)}
      </View>
      {asked.under.map((line, i) => <Text key={i} style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{line}</Text>)}
    </Reveal>
  );
}
