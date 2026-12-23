import React from 'react';
import { ScrollView, View } from 'react-native';
import type { RegisterLevel } from '../../reader/registerLevel';
import { LANGUAGES } from '../../reader/languages';
import type { Partner, Rehearsal, Starter } from '../../reader/situations';
import { haptic } from '../haptics';
import { Button, Help, Screen, Segments, Tag, Text } from '../kit';
import { RegisterPicker } from '../reader/RegisterPicker';
import { radius, readable, smooth, space, type, useTheme } from '../theme';
import type { Correction } from '../../reader/api';
import { HandsFreeStart } from './HandsFreeBar';
import { FromLastTime } from './SituationEarlier';
import { StarterChoice } from './SituationOpening';

/**
 * Situations opened from a cram, a theme or a course unit (Rehearse): the scene is that one's, so there's nothing to
 * pick, and Claude is asked to work its words in where they fit (never to require them). Start begins
 * the conversation (Talk hands-free, with the microphone opening by itself); Pick a different scene goes to the usual scene screen.
 */
export function SituationRehearse({ title, rehearsal, register, settingsRegister, onRegister, partner, onPartner, earlier, starter, onStarter, onStart, onPickOther }: {
  title: string;
  rehearsal: Rehearsal;
  /** This scene's own register: the cram's to begin with, until it's changed here. */
  register: RegisterLevel | undefined;
  settingsRegister: RegisterLevel | undefined;
  onRegister: (register: RegisterLevel | undefined) => void;
  /** Who Claude plays: the person the learner is talking with, who asks about the scene ('tutor'), or a person the scene calls for. */
  partner: Partner;
  onPartner: (partner: Partner) => void;
  /** What was corrected last time, which this conversation brings back. */
  earlier: readonly Correction[];
  /** Who says the first line. */
  starter: Starter;
  onStarter: (starter: Starter) => void;
  /** `handsFree`: Talk hands-free was tapped rather than Start. */
  onStart: (handsFree: boolean) => void;
  onPickOther: () => void;
}) {
  const c = useTheme();
  const n = rehearsal.words.length;
  return (
    <Screen title={title} largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
        <View style={{ backgroundColor: c.surface, borderRadius: radius.m, ...smooth, padding: space.l, gap: space.s, alignItems: 'center' }}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>Your scene</Text>
          <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{rehearsal.scene}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>Claude plays the other person using words from your deck, and tells you at the end what to fix.</Text>
          {n ? <Tag text={`Leaning on ${n} ${n === 1 ? 'word' : 'words'}`} color={c.accentInk} fill={c.accentFill} /> : null}
          {rehearsal.prepared.length && partner === 'tutor' ? <Tag text="Asks about your talking points" color={c.accentInk} fill={c.accentFill} /> : null}
        </View>
        <View style={{ gap: space.s }}>
          <Segments<Partner>
            options={[{ value: 'tutor', label: 'A conversation' }, { value: 'scene', label: 'A scene' }]}
            value={partner}
            onChange={onPartner}
          />
          <Help>{partner === 'tutor' ? `Claude is the person you're talking with and asks you about "${rehearsal.scene}".` : `Claude plays a person from "${rehearsal.scene}", and you play the other part.`}</Help>
        </View>
        <RegisterPicker own={register} settings={settingsRegister} onChange={onRegister} />
        <FromLastTime language={rehearsal.language} earlier={earlier} />
        <StarterChoice starter={starter} onStarter={onStarter} />
        <Button label="Start" onPress={() => { haptic.tap(); onStart(false); }} />
        <HandsFreeStart speech={LANGUAGES[rehearsal.language].speech} onStart={() => onStart(true)} />
        <Button label="Pick a different scene" variant="secondary" onPress={() => { haptic.tap(); onPickOther(); }} />
      </ScrollView>
    </Screen>
  );
}
