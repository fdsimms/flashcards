import React from 'react';
import { View } from 'react-native';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { contrastChip, contrastSet, contrastTitle } from '../tools/contrasts';
import type { DrillQuestion } from '../tools/skills';
import { ContrastWords } from './grammarBook/PageParts';
import { Button, Tag, Text } from './kit';
import { RomanizationButton } from './Romanization';
import { space, type, useTheme } from './theme';

/**
 * A Which word fits card's lesson, before a new one's meanings to sort and again from its results: the words, each with the
 * rule for when it's the one and a few sentences. The sentences the card goes on to `asked` aren't among them.
 */
export function ContrastLesson({ set, language, asked, say, onBack }: { set: string; language: Language; asked: readonly DrillQuestion[]; say: (text: string, speech: string) => void; /** Opened from the results: the way back to them. */ onBack?: () => void }) {
  const c = useTheme();
  const found = contrastSet(set)?.set;
  if (!found) return null;
  const { name, speech } = LANGUAGES[language];
  const english = found.words.some((w) => w.label);
  return (
    <View style={{ alignSelf: 'stretch', gap: space.l }}>
      <View style={{ gap: space.m }}>
        {/* The lesson is drawn outside SwipeCard, so has no language pill: a tag names the language. */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <Tag text={name} color={c.countNew} fill={c.countNewFill} />
          <Tag text={contrastChip(set)} color={c.countNew} fill={c.countNewFill} icon="text.badge.checkmark" />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Text accessibilityRole="header" accessibilityLanguage={english ? 'en-US' : speech} style={{ ...type.largeTitle, color: c.text, flex: 1 }}>{contrastTitle(found)}</Text>
          {found.sentences.some((q) => q.roman) ? <RomanizationButton /> : null}
        </View>
      </View>
      <ContrastWords language={language} set={set} asked={asked.flatMap((q) => (q.kind === 'contrast' && q.setId === set ? [q.index] : []))} romanized onPlay={(text) => say(text, speech)} />
      {onBack ? <Button label="Back to your answers" onPress={onBack} /> : null}
    </View>
  );
}
