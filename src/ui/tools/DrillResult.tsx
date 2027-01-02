import React, { useMemo } from 'react';
import { View } from 'react-native';
import { FRIENDS } from '../../reader/justTalk';
import { neededHelp, saidIt, sentencesSaid, usesWent, type Drill, type DrillUse } from '../../reader/picture/drill';
import { TUTOR } from '../../reader/picture/lesson';
import type { Chat } from '../../reader/situations';
import { Group, Help, NavRow, Section, Text } from '../kit';
import { AllHelped } from './TutorResult';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';

/** How a drill went: how many sentences were said, each use and whether it came by itself, and once it's `over` what to do with it next. */
export function DrillResult({ chat, drill, over, onDrill, onTell }: { chat: Chat; drill: Drill; over?: boolean; /** Drills only these. */ onDrill?: (uses: DrillUse[]) => void; /** Talks with the friend, where the word comes up. */ onTell?: () => void }) {
  const c = useTheme();
  const { said, uses, help } = useMemo(() => ({ said: sentencesSaid(chat), uses: usesWent(chat, drill).filter((u) => u.how), help: neededHelp(chat, drill) }), [chat, drill]);
  const friend = FRIENDS[chat.language].name, only = over && onDrill && help.length > 0 && help.length < drill.uses.length, talk = over && onTell && said > 0;
  return (
    <View style={{ gap: space.l }}>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: c.surface, borderRadius: radius.l, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, padding: space.l, gap: space.s }}>
        <Text accessibilityRole="header" style={{ ...type.title, color: c.text }}>{drill.word}</Text>
        {uses.length ? <Text style={{ ...type.body, color: c.textSecondary }}>{said ? saidIt(said) : "You didn't say it in a sentence this time."}</Text> : <Help>{`You finished before you answered ${TUTOR.name}.`}</Help>}
        {uses.map(({ use, how }) => (
          <View key={use.key} accessible style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space.m, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.s }}>
            <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 140 }}>
              <Text style={{ ...type.headline, color: c.text }}>{use.text}</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{use.english}</Text>
            </View>
            <Text style={{ ...type.footnote, fontWeight: '600', color: how === 'own' ? c.goodInk : c.warningInk }}>{how === 'own' ? 'On your own' : 'With help'}</Text>
          </View>
        ))}
      </View>
      {only || talk ? (
        <Section title="More">
          <Group>
            {only ? <NavRow first label={help.length === 1 ? help[0]!.word : help.map((u) => u.text).join('\n')} detail={help.length === 1 ? 'Drill only the one you needed help with.' : 'Drill only the ones you needed help with.'} onPress={() => onDrill(help)} /> : null}
            {talk ? <NavRow first={!only} label={`Use it with ${friend}`} detail={`A talk where ${drill.word} comes up a lot`} onPress={onTell} /> : null}
          </Group>
        </Section>
      ) : null}
      {uses.length ? <AllHelped chat={chat} /> : null}
    </View>
  );
}
