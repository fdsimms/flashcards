import React, { useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { failureText } from '../core/failure';
import { supportsOnDevice } from '../../modules/speech-on-device';
import { NORWEGIAN_TONES_CREDIT } from '../core/norwegianTones';
import { hearingText, recognitionLocale } from '../core/speaking';
import type { Repo } from '../db/repo';
import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { SettingAnchor, SettingFocus, useSettingFocus } from './settingFocus';
import { Group, Help, Screen, Section, SECTION_GAP, SwitchRow, Text, ValueRow } from './kit';
import { space, type, useTheme, readable } from './theme';
import { supportedLocales } from './useSpokenAnswer';
import { AccentDictionarySettings } from './AccentDictionarySettings';
import { pitchEveryLanguage } from './pitchPrefs';
import { SpeakerSetting } from './SpeakerSetting';

/**
 * Settings, Speaking: Answer by speaking (src/core/speaking.ts), off until turned on, Speaking about
 * yourself (SpeakerSetting.tsx), Record yourself's
 * pitch line in every language (pitchPrefs.ts), and which of
 * the app's languages this iPhone can hear. Whether a language is heard on the phone or by Apple's
 * servers isn't something iOS says, so the list doesn't either.
 */
export function SpeakingSettings({ repo, setting }: {
  repo: Repo;
  /** The setting Settings' search opened the screen for (a `SettingsEntry.id`): the screen scrolls to it. */
  setting?: string;
}) {
  const c = useTheme();
  const focus = useSettingFocus(setting);
  const [on, setOn] = useState<boolean>();
  const [locales, setLocales] = useState<string[] | null>(null);
  const pitchEvery = pitchEveryLanguage.use();
  useEffect(() => { repo.answerBySpeaking().then(setOn).catch(() => setOn(false)); }, [repo]);
  useEffect(() => { supportedLocales().then(setLocales).catch(() => setLocales([])); }, []);

  const choose = async (value: boolean) => {
    try {
      await repo.saveAnswerBySpeaking(value);
      setOn(value);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };

  return (
    <Screen title="Speaking">
      <ScrollView {...focus.scrollProps} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: SECTION_GAP }}>
        <SettingFocus value={focus.found}>
        <Section
          footer={(
            <Help>
              Speech is turned into text on this iPhone when iOS supports the language, and by Apple's servers otherwise.
              You still rate each card yourself.
            </Help>
          )}
        >
          <Group>
            <SwitchRow
              first
              label="Answer by speaking"
              hint="A microphone beside Type it, Sentences and Situations. What you say is turned into text and compared, like typing. On a card with a recording, it also keeps your voice to play back next to it."
              value={!!on}
              onValueChange={(v) => void choose(v)}
            />
          </Group>
        </Section>
        <SpeakerSetting />
        <SettingAnchor id="pitchLine">
        <Section
          title="Record yourself"
          footer={<Help>The pitch line shows in Thai, Japanese and Norwegian, where a word's pitch tells it from another. It's worked out on this iPhone, and your recording never leaves it.</Help>}
        >
          <Group>
            <SwitchRow
              first
              label="Pitch line in every language"
              hint="After you record a card's word, draw your pitch over the recording's in every language, not only those."
              value={pitchEvery}
              onValueChange={pitchEveryLanguage.save}
            />
          </Group>
        </Section>
        </SettingAnchor>
        <AccentDictionarySettings />
        <SettingAnchor id="norwegianTones">
        <Section
          title="Norwegian tones"
          footer={<Help>{`Shows a Norwegian word's tone on a card's back, on a word you tap in Read & Listen, and in the word tone check. These are East Norwegian's tones, as the recordings speak them. About 645,000 words, in the app, so it works offline. ${NORWEGIAN_TONES_CREDIT}`}</Help>}
        >
          <Group>
            <ValueRow first label="Tone dictionary">
              <Text style={{ ...type.subhead, color: c.textSecondary }}>In the app</Text>
            </ValueRow>
          </Group>
        </Section>
        </SettingAnchor>
        <Section
          title="On this iPhone"
          footer={(
            <Help>
              {"Languages iOS can't recognize have no microphone. Ones that need Apple's servers have none while you're offline. Adding the language in the iPhone's Settings, General, Keyboard, Dictation may let this iPhone recognize it offline."}
            </Help>
          )}
        >
          <Group>
            {LANGUAGE_ORDER.filter((l) => l !== 'en').map((l, i) => {
              const locale = locales ? recognitionLocale(LANGUAGES[l].speech, locales) : undefined;
              const heard = locales ? !!locale : null;
              return (
                <ValueRow key={l} first={i === 0} label={LANGUAGES[l].name}>
                  <Text style={{ ...type.subhead, color: heard ? c.countDue : c.textSecondary }}>
                    {hearingText(heard, locale ? supportsOnDevice(locale) : null)}
                  </Text>
                </ValueRow>
              );
            })}
          </Group>
        </Section>
        </SettingFocus>
      </ScrollView>
    </Screen>
  );
}
