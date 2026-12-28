import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { askedSummary } from '../core/answerFirst';
import type { DeckRow } from '../core/deckTree';
import { failureText } from '../core/failure';
import { languagesWithCards } from '../core/maintaining';
import type { Repo } from '../db/repo';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { useApp } from './AppContext';
import { Group, Help, NavRow, Screen, Section, SECTION_GAP, SwitchRow } from './kit';
import { SheetScroll } from './SheetScroll';

/** "Languages to ask", under Answer before you see it: which languages it applies to (src/core/answerFirst.ts). */

/** The languages turned off, read each time the screen is shown; undefined until then. */
function useAnswerFirstOff(repo: Repo) {
  const [off, setOff] = useState<Language[]>();
  useFocusEffect(useCallback(() => { repo.answerFirstOff().then(setOff, () => setOff([])); }, [repo]));
  return [off, setOff] as const;
}

/** The row on Settings, Decks and cards, saying which languages are asked. */
export function AnswerLanguagesRow({ onOpen }: { onOpen: (route: string) => void }) {
  const { repo, decks } = useApp();
  const [off] = useAnswerFirstOff(repo);
  return <NavRow label="Languages to ask" value={off && askedSummary(languagesWithCards(decks), off)} onPress={() => onOpen('/answer-languages')} />;
}

export function AnswerLanguages({ repo, decks }: { repo: Repo; decks: DeckRow[] }) {
  const [off, setOff] = useAnswerFirstOff(repo);
  const [on, setOn] = useState(true);
  useFocusEffect(useCallback(() => { repo.answerFirst().then(setOn, () => setOn(true)); }, [repo]));
  const languages = useMemo(() => languagesWithCards(decks), [decks]);

  // Saved first, then shown, so the screen never shows a setting that isn't stored.
  const choose = async (language: Language, ask: boolean) => {
    if (!off) return;
    const next = ask ? off.filter((l) => l !== language) : [...off, language];
    try {
      await repo.saveAnswerFirstOff(next);
      setOff(next);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };

  return (
    <Screen title="Languages to ask">
      <SheetScroll gap={SECTION_GAP}>
        {!on ? (
          <Help>Turn on Answer before you see it to choose languages.</Help>
        ) : !languages.length ? (
          <Help>No deck here is named after a language yet. Name one after it, e.g. Thai or Polski, and it shows up here.</Help>
        ) : (
          <Section footer={<Help>When a language is off, Show answer is the main button. Type it is still there.</Help>}>
            <Group>
              {languages.map((l, i) => (
                <SwitchRow key={l} first={i === 0} label={LANGUAGES[l].name} value={off && !off.includes(l)} onValueChange={(ask) => void choose(l, ask)} />
              ))}
            </Group>
          </Section>
        )}
      </SheetScroll>
    </Screen>
  );
}
