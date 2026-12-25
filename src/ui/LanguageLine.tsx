import React from 'react';
import { Image, View } from 'react-native';
import type { GlossLanguage } from '../reader/api';
import { glossInfo } from '../reader/languages';
import { FLAG_IMAGES } from './flagImages';
import { Block, useGhost } from './Ghost';
import { PageTitle, Text } from './kit';
import { radius, space, type, useTheme } from './theme';

const FLAG_SIZE = 20;

/** The language a page is about, under its title: its flag and its name. */
export function LanguageLine({ language }: { language: GlossLanguage }) {
  const c = useTheme();
  const ghost = useGhost();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      {/* The name beside it says the same to VoiceOver. */}
      {ghost
        ? <Block style={{ width: FLAG_SIZE, height: FLAG_SIZE, borderRadius: radius.pill }} />
        : <Image source={FLAG_IMAGES[language]} accessible={false} accessibilityIgnoresInvertColors resizeMode="contain" style={{ width: FLAG_SIZE, height: FLAG_SIZE }} />}
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{glossInfo(language).name}</Text>
    </View>
  );
}

/**
 * A grammar page's title with its language under it. Languages share names for their grammar ("Imperfect" is in Spanish,
 * French and Greek), and a page opens from search, a text or another language's page, so its title alone doesn't say which.
 */
export function LanguageTitle({ language, children }: { language: GlossLanguage; children: string }) {
  return (
    <View style={{ gap: space.xs }}>
      <PageTitle>{children}</PageTitle>
      <LanguageLine language={language} />
    </View>
  );
}
