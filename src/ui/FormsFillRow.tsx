import React, { useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { FILL_EXAMPLES, fillsForms } from '../anki/formsFill';
import { failureText } from '../core/failure';
import type { Language } from '../reader/api';
import { useApp } from './AppContext';
import { Group, Help, Section, SwitchRow } from './kit';

/**
 * Whether the server fills in words' forms once a day (src/anki/formsFill.ts), on a deck's Skill cards screen: the
 * sentences and lessons there ask for a form only of the words that have it. Shown for a language with forms to fill,
 * once there is a collection to keep the choice in.
 */
export function FormsFillRow({ language }: { language: Language }) {
  const { repo } = useApp();
  const [on, setOn] = useState<boolean | null>(null);
  const saving = useRef(false);
  const example = FILL_EXAMPLES[language];
  useEffect(() => {
    let live = true;
    repo.ankiFormsFill().then((config) => { if (live) setOn(config && fillsForms(config, language)); }).catch(() => undefined);
    return () => { live = false; };
  }, [repo, language]);
  if (!example || on === null) return null;

  const change = async (next: boolean) => {
    if (saving.current) return;
    saving.current = true;
    setOn(next);
    try {
      await repo.setAnkiFormsFill(language, next);
    } catch (e) {
      setOn(!next);
      Alert.alert(next ? "Couldn't turn on filling in word forms" : "Couldn't turn off filling in word forms", failureText(e, { next: 'Try again.' }));
    } finally {
      saving.current = false;
    }
  };
  return (
    <Section footer={<Help>{"Sentences and grammar lessons ask for a word's forms once it has them. You aren't asked to check the ones your server adds. It never changes forms that are already there."}</Help>}>
      <Group>
        <SwitchRow
          first
          label="Fill in word forms automatically"
          hint={`Once a day, your server adds the forms of words that have none, e.g. ${example.form} for ${example.word}.`}
          value={on}
          onValueChange={(next) => void change(next)}
        />
      </Group>
    </Section>
  );
}
