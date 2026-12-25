import { useRouter } from 'expo-router';
import React from 'react';
import { useOpenOnce } from './useOpenOnce';
import { ScrollView, View } from 'react-native';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { ipaBreakdown } from '../tools/ipaGuide';
import { IpaSoundRow } from './IpaSoundRow';
import { Group, Help, NavRow, Screen, Text } from './kit';
import { sheetClose } from './sheetClose';
import { SHEET_PAD } from './TableSheet';
import { readable, space, type, useTheme } from './theme';
import { useGuideVoice } from './useGuideVoice';

/**
 * A word's IPA explained (the `ipa` sheet, opened from IpaPill.tsx on a card or in Look up, and a word popup's How it's said): each of its sounds once, in order,
 * with a word to hear (ipaGuide.ts's `ipaBreakdown`), then what its marks mean (stress, length, tone),
 * and the language's whole table on How it sounds' IPA tab.
 */
export function IpaSheet({ ipa, language, allSounds }: {
  ipa: string;
  language: Language;
  /** Offers the language's whole table (How it sounds' IPA tab), left out over another sheet (the `ipa` route). */
  allSounds: boolean;
}) {
  const c = useTheme();
  const router = useRouter();
  // Only the sounds tapped are recorded: the guide itself records the rest, when it's opened.
  const onSay = useGuideVoice(language, { ahead: false });
  // The sheet closes, then the guide opens: a double tap would close twice, taking the card under it too.
  const openSounds = useOpenOnce(() => { router.back(); router.push({ pathname: '/sounds', params: { language, tab: 'ipa' } }); });
  const { parts, marks } = ipaBreakdown(ipa, language);
  const info = LANGUAGES[language];
  return (
    <Screen title="How it's said" largeTitle={false} toolbar={sheetClose(() => router.back())}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: SHEET_PAD, paddingVertical: space.l, gap: space.m }}>
        <Text style={{ ...type.title, lineHeight: 34, paddingVertical: space.xs, fontWeight: '500', color: c.text, textAlign: 'center' }} accessibilityLabel={`Pronunciation ${ipa}`}>{ipa}</Text>
        {parts.length ? (
          <>
            <Help>Tap a sound to hear a word with it.</Help>
            <View>
              {parts.map((p, i) => <IpaSoundRow key={p.written} written={p.written} sound={p.sound} language={language} first={i === 0} onSay={onSay} />)}
            </View>
          </>
        ) : (
          <Help>There are no IPA symbols here to explain.</Help>
        )}
        {marks.map((m) => <Help key={m.hint}>{m.hint}</Help>)}
        {allSounds ? <Group>
          <NavRow
            first
            icon={{ name: 'waveform', color: c.accent }}
            label={`All ${info.name} sounds`}
            // The sheet closes first, so the guide opens over the card and Back returns to it, rather than pushing on top of a sheet.
            onPress={openSounds}
          />
        </Group> : null}
      </ScrollView>
    </Screen>
  );
}
