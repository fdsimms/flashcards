import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Api, Language } from '../../reader/api';
import type { HearingWord } from '../../tools/hearing';
import { LANGUAGES } from '../../reader/languages';
import { STRESS_PAIRS } from '../../tools/russian/stressPairs';
import { useApp } from '../AppContext';
import { Group, Help, Section, Text } from '../kit';
import { PlayPill } from '../PlayButton';
import { space, type, useTheme } from '../theme';
import { useHearingAudio } from '../tools/useHearingAudio';
import { BookRow } from './BookRow';

/**
 * Words told apart by their stress alone, side by side with a button to hear both. They're spelled the same, so the
 * phone's voice can't say which is meant: only Read & Listen's voices can (`HearingWord.ipa`), and without it they're
 * only shown.
 */
export function StressPairs({ language, api }: { language: Language; api: Api | null }) {
  const c = useTheme();
  const { repo } = useApp();
  const { playInTurn, ready } = useHearingAudio(repo, api, language, { ahead: false });
  // What was tapped last, and how many taps so far: each is heard in the next voice.
  const [wanted, setWanted] = useState<{ pair: readonly HearingWord[]; turn: number } | null>(null);
  const [failed, setFailed] = useState(false);
  // Ends the tapped button's spinner, once its words are heard or couldn't be.
  const settle = useRef<() => void>(() => undefined);
  const play = (pair: readonly HearingWord[]) => new Promise<void>((resolve) => {
    settle.current = resolve;
    setWanted((w) => ({ pair, turn: w ? w.turn + 1 : 0 }));
  });
  // A tap before the voices are known waits for them.
  useEffect(() => {
    if (!wanted || !ready) return;
    let live = true;
    void playInTurn(wanted.pair, wanted.turn).then((heard) => { if (live) { setFailed(heard.kind === 'none'); settle.current(); } });
    return () => { live = false; };
  }, [wanted, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Section title="Spelled the same, stressed differently" footer={failed ? <Help>Couldn't play these words. They need their recordings, and your server couldn't be reached. Try again when you're online.</Help> : undefined}>
      <Group>
        {STRESS_PAIRS.map((pair, i) => (
          <BookRow key={pair[0].say} first={i === 0} right={api ? <PlayPill label={`Play ${pair[0].word} and ${pair[1].word}`} onPlay={() => play(pair)} /> : null}>
            <View style={{ flexDirection: 'row', gap: space.m }}>
              {pair.map((w) => (
                <View key={w.word} accessible style={{ flex: 1, gap: 2 }}>
                  <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.deckName, color: c.text }}>{w.word}</Text>
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{w.meaning}</Text>
                </View>
              ))}
            </View>
          </BookRow>
        ))}
      </Group>
    </Section>
  );
}
