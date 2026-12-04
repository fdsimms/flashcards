import React from 'react';
import { azureVoiceName } from '../../core/voices';
import type { Language } from '../../reader/api';
import type { Particle } from '../../reader/lessons';
import { Group, Help, NavRow } from '../kit';
import { SettingAnchor } from '../settingFocus';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { LessonTurnSettings } from './LessonTurnSettings';

/** Settings, Audio lessons: how audio lessons sound. Kept here, with Read & Listen's other screens, because it reads its types. */
export function LessonSettingsRows({ readerOn, narrator, defaultNarrator, language, particle, onOpen }: {
  readerOn: boolean;
  narrator: string;
  defaultNarrator?: string;
  language: Language;
  /** Thai's polite ending, from Speaking about yourself (Settings, Speaking), where it's changed. */
  particle: Particle;
  onOpen: (route: string) => void;
}) {
  // The same settings as the lesson player's switches, held by the shared player (useLessonWaits, useLessonTurns).
  const { waits, turns } = useReaderPlayerHost();
  // Lessons are made by Read & Listen's server, so with it off there is nothing here to set.
  if (!readerOn) {
    return (
      <>
        <Group>
          <NavRow first label="Read & Listen" detail="Off. Audio lessons are made by its server" onPress={() => onOpen('/read-settings')} />
        </Group>
        <Help>Turn on Read & Listen to make audio lessons and choose how they sound.</Help>
      </>
    );
  }
  return (
    <>
      <Group>
        <NavRow first label="Narrator" detail={narrator || defaultNarrator ? azureVoiceName(narrator || defaultNarrator!) : "The server's own voice"} onPress={() => onOpen('/read-narrator')} />
      </Group>
      <SettingAnchor id={['lessonWait', 'lessonListen', 'lessonPlayBack']}>
        <Group>
          <LessonTurnSettings waits={waits} turns={turns} />
        </Group>
      </SettingAnchor>
      <Help>
        The microphone is on only during a pause. Only its loudness is checked, to tell when you've stopped, and your answer stays on
        this iPhone and is deleted after it plays. While either setting is on, Bluetooth headphones sound like a phone call during a
        lesson. You can also change these on each lesson's screen.
      </Help>
      {language === 'th' ? (
        <>
          <Group>
            <NavRow first label="Speaking about yourself" detail={particle === 'khrap' ? 'ครับ (khrap)' : 'ค่ะ (kha)'} onPress={() => onOpen('/speaking?setting=speaker')} />
          </Group>
          <Help>
            Every phrase you learn ends with this polite word, said in {particle === 'khrap' ? "the man's" : "the woman's"} voice, and
            you play {particle === 'khrap' ? 'the man' : 'the woman'} in the conversation at the end. It applies to lessons you make from now on.
          </Help>
        </>
      ) : null}
    </>
  );
}
