import React from 'react';
import { Alert } from 'react-native';
import { failureText } from '../core/failure';
import { SPEAKERS, type Speaker } from '../core/speaker';
import { CheckRow, Group, Help, Section } from './kit';
import { SettingAnchor } from './settingFocus';
import { speakerPref } from './speakerPref';

/**
 * Settings, Speaking's "Speaking about yourself" (src/core/speaker.ts): the forms the learner uses
 * about themselves. Frames and Which word fits follow it (`setSpeakerForms`), and Thai's polite ending
 * everywhere a Thai phrase is made for them.
 */
export function SpeakerSetting() {
  const speaker = speakerPref.use();
  const choose = async (value: Speaker) => {
    try {
      await speakerPref.save(value);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };
  return (
    <SettingAnchor id="speaker">
      <Section
        title="Speaking about yourself"
        footer={(
          <Help>
            {'Sentences Franki makes about you use your forms (zrobiłem or zrobiłam, cansado or cansada), and Thai phrases end with ครับ or ค่ะ to match.'}
            {speaker === null ? " Until you choose, they leave out words that change with it, and Thai uses ครับ." : ''}
          </Help>
        )}
      >
        <Group accessibilityRole="radiogroup">
          {SPEAKERS.map((s, i) => (
            <CheckRow key={s.value} first={i === 0} label={s.label} selected={speaker === s.value} onPress={() => void choose(s.value)} />
          ))}
        </Group>
      </Section>
    </SettingAnchor>
  );
}
