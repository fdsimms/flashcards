import React, { useState } from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { GOING_PERSONS, GOING_PREFIX_NOTE, GOING_PREFIXES, GOING_ROWS, GOING_WAYS, type GoingVerb } from '../../tools/russian/going';
import { shownStress } from '../../tools/russian/stress';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Group, Section, Text } from '../kit';
import { PlayPill } from '../PlayButton';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { BookRow, MarkedText } from './BookRow';
import { BookSentence } from './BookSentence';
import type { OnPlay } from './CaseParts';

/** The page for Russian's verbs for going: a grid of them to pick from, and what the letters at the front of one say. */
export function GoingPlaces({ language, onPlay }: { language: Language; onPlay: OnPlay }) {
  const c = useTheme();
  const { speech } = LANGUAGES[language];
  const [picked, setPicked] = useState<GoingVerb>(GOING_ROWS[0].verbs[0]);
  return (
    <>
      <Section title="Which verb">
        <View accessibilityRole="radiogroup" style={{ gap: space.m }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', gap: space.s }}>
            {GOING_WAYS.map((way) => <Text key={way} style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary, flex: 1, textAlign: 'center' }}>{way}</Text>)}
          </View>
          {GOING_ROWS.map(({ name, verbs }) => (
            <View key={name} style={{ gap: space.xs }}>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{name}</Text>
              <View style={{ flexDirection: 'row', gap: space.s }}>
                {verbs.map((v, i) => {
                  const on = v === picked;
                  return (
                    <HoverPressable
                      key={v.verb}
                      hover="lift"
                      onPress={() => { haptic.select(); setPicked(v); }}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${v.verb}. ${name}. ${GOING_WAYS[i]}`}
                      style={({ pressed }) => ({ flex: 1, minHeight: MIN_TAP + space.s, alignItems: 'center', justifyContent: 'center', padding: space.s, borderRadius: radius.m, ...smooth, borderWidth: 1, borderColor: on ? c.accent : c.border, backgroundColor: on ? c.accent : c.surface, opacity: pressed ? 0.75 : 1 })}
                    >
                      <Text accessibilityLanguage={speech} style={{ ...type.title, color: on ? c.onAccent : c.text }}>{shownStress(language, v.verb)}</Text>
                    </HoverPressable>
                  );
                })}
              </View>
            </View>
          ))}
        </View>
        <View style={{ gap: space.m, backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            {/* Keyed on the verb: a sentence keeps its popup and its words' meanings, which belong to the one before. */}
            <View style={{ flex: 1 }}><BookSentence key={picked.verb} language={language} marked={picked.text} english={picked.english} /></View>
            <PlayPill raised label="Play the example" onPlay={() => onPlay(picked.text, language)} />
          </View>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            {GOING_PERSONS.map((who, i) => (
              <View key={who} accessible style={{ flex: 1 }}>
                <Text accessibilityLanguage={speech} style={{ ...type.footnote, color: c.textSecondary }}>{shownStress(language, who)}</Text>
                <Text accessibilityLanguage={speech} style={{ ...type.headline, color: c.text }}>{shownStress(language, picked.forms[i])}</Text>
              </View>
            ))}
          </View>
        </View>
      </Section>
      <Section title="Where the trip goes">
        <MarkedText language={language} text={GOING_PREFIX_NOTE} />
        <Group>
          {GOING_PREFIXES.map((p, i) => {
            const text = p.before + p.prefix + p.after;
            return (
              <BookRow key={p.says} first={i === 0} right={<PlayPill label={`Play "${text}"`} onPlay={() => onPlay(text, language)} />}>
                <Text style={{ ...type.subhead, color: c.textSecondary }}>{p.says}</Text>
                <BookSentence language={language} before={p.before} marked={p.prefix} after={p.after} english={p.english} />
              </BookRow>
            );
          })}
        </Group>
      </Section>
    </>
  );
}
