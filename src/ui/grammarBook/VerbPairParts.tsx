import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { verbPairs } from '../../tools/grammarBook/verbPairs';
import { ASPECT_USES } from '../../tools/russian/aspectUses';
import { shownStress } from '../../tools/russian/stress';
import { Group, Help, Icon, Section, Text } from '../kit';
import { PlayPill } from '../PlayButton';
import { aspectColor, radius, smooth, space, type, useTheme } from '../theme';
import { BookRow } from './BookRow';
import { BookSentence } from './BookSentence';
import { useWordChoice, type OnPlay } from './CaseParts';
import type { LearnersBook } from './useBook';

/** The page for the two verbs of a pair: when each is used, and both in each time on one of the learner's own pairs. */
export function VerbPairs({ language, learner, onPlay }: { language: Language; learner: LearnersBook; onPlay: OnPlay }) {
  const c = useTheme();
  return (
    <>
      {ASPECT_USES.map(({ verb, aspect, uses }) => {
        const ink = aspectColor(c, aspect);
        const name = shownStress(language, verb);
        return (
          <View key={verb} style={{ gap: space.s }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Icon name={aspect === 'perfective' ? 'checkmark.circle' : 'repeat'} size={20} weight="semibold" color={ink} />
              <Text accessibilityRole="header" accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.title, color: ink, flex: 1 }}>{name.charAt(0).toLocaleUpperCase() + name.slice(1)}</Text>
            </View>
            <Group>
              {uses.map((u, i) => (
                <BookRow key={u.what} first={i === 0} right={<PlayPill label={`Play "${u.text}"`} onPlay={() => onPlay(u.text, language)} />}>
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{u.what}</Text>
                  <BookSentence language={language} marked={u.text} english={u.english} />
                </BookRow>
              ))}
            </Group>
          </View>
        );
      })}
      <OnYourVerbs language={language} learner={learner} />
    </>
  );
}

function OnYourVerbs({ language, learner: { notes, studied, loaded } }: { language: Language; learner: LearnersBook }) {
  const c = useTheme();
  const { word: pair, chips } = useWordChoice(useMemo(() => verbPairs(notes, studied, language), [notes, studied, language]), language);
  const { speech } = LANGUAGES[language];
  const row = { flexDirection: 'row', alignItems: 'center', gap: space.s, paddingVertical: space.m, paddingHorizontal: space.m } as const;
  const [time, form] = [{ ...type.subhead, color: c.textSecondary, flex: 2 }, { ...type.body, color: c.text, flex: 4 }];
  const verb = { ...type.headline, flex: 4 };
  return (
    <Section title="On your verbs">
      {pair ? (
        <>
          {chips}
          <View style={{ borderRadius: radius.m, ...smooth, overflow: 'hidden' }}>
            <View accessible style={row}>
              <Text style={time}>{pair.meaning}</Text>
              <Text accessibilityLanguage={speech} style={{ ...verb, color: aspectColor(c, 'imperfective') }}>{pair.imperfective.stressed ?? pair.imperfective.word}</Text>
              <Text accessibilityLanguage={speech} style={{ ...verb, color: aspectColor(c, 'perfective') }}>{pair.perfective.stressed ?? pair.perfective.word}</Text>
            </View>
            {pair.rows.map((r, i) => (
              <View key={r.name} accessible style={{ ...row, backgroundColor: i % 2 ? undefined : c.fill }}>
                <Text style={time}>{r.name}</Text>
                <Text accessibilityLanguage={speech} style={form}>{r.imperfective}</Text>
                {r.perfective ? <Text accessibilityLanguage={speech} style={form}>{r.perfective}</Text> : <Text style={{ ...form, color: c.textSecondary }}>none</Text>}
              </View>
            ))}
          </View>
        </>
      ) : loaded ? <Help>Your deck has no pair with both of its verbs yet.</Help> : null}
      <Text style={{ ...type.body, color: c.text }}>{"A whole action can't be going on right now, so the second verb has no present. Its present endings mean the future."}</Text>
    </Section>
  );
}
