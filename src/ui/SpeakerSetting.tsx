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
            {'Sentences about yourself use these forms: zrobiłem or zrobiłam in Polish, cansado or cansada in Spanish. Thai phrases made for you end with the polite word that matches: ครับ or ค่ะ. That includes drills, audio lessons, Situations, crams, new cards\' example sentences, and Claude\'s checks of what you write.'}
            {speaker === null ? " Until you choose, sentences made for you leave out words that change with it, and Thai uses ครับ." : ''}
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
