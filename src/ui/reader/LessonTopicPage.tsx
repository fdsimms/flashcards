import React, { useState } from 'react';
import { View } from 'react-native';
import { lessonRequestWords } from '../../core/lessonWords';
import { ApiError, type Api, type Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import type { Particle } from '../../reader/lessons';
import { Button, ErrorNote, Field, Help, Screen, SECTION_GAP } from '../kit';
import { sheetFooter, SheetScroll } from '../SheetScroll';
import { space, usePaper } from '../theme';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { LessonTopics } from './LessonTopics';
import { LessonWords } from './LessonWords';
import { useLessonWords } from './useLessonWords';

/**
 * A lesson on a topic, on its own screen from the Listen tab's New lesson (docs/read-and-listen/architecture.md,
 * Audio lessons): a scene typed in, and words to teach if chosen; the server writes and speaks it in the
 * background, and it shows in the list as it's made. Nothing here grades a card or writes a note.
 */
export function LessonTopicPage({ title, api, language, narrator, particle, onMade }: {
  title: string;
  api: Api;
  language: Language;
  narrator: string;
  particle: Particle;
  onMade: () => void;
}) {
  const c = usePaper();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [scene, setScene] = useState('');
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chosen = useLessonWords(language);

  const make = async () => {
    const text = scene.trim();
    if (!text || asking) return;
    setAsking(true);
    setError(null);
    try {
      await api.makeLesson(language, text, narrator || undefined, language === 'th' ? particle : undefined, chosen.words.length ? lessonRequestWords(chosen.words) : undefined);
      setScene('');
      chosen.clear();
      onMade();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't ask for the lesson. Try again.");
    } finally {
      setAsking(false);
    }
  };

  const words = chosen.words.length;
  return (
    <Screen title={title} {...sheetFooter(c, <Button label="Make lesson on this topic" onPress={make} busy={asking} disabled={!scene.trim()} />)}>
      <SheetScroll gap={SECTION_GAP} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" keyboard={bottomPadding} {...scrollProps}>
        {error ? <ErrorNote message={error} /> : null}
        <View style={{ gap: space.m }}>
          <Field
            label="Topic"
            value={scene}
            onChangeText={setScene}
            placeholder={words ? "e.g. Where you'd use them, like at a cafe" : 'e.g. Ordering a coffee'}
            maxLength={200}
            returnKeyType="done"
            onSubmitEditing={make}
          />
          <LessonTopics api={api} language={language} words={chosen.words} onPick={setScene} />
        </View>
        <LessonWords words={chosen.words} onRemove={chosen.remove} onClear={chosen.clear} />
        <View style={{ gap: space.s }}>
          <Help>
            {words
              ? `Claude writes the dialogue around your ${words === 1 ? 'word' : `${words} words`} and teaches every one of them, and a voice records the lesson with spaces for you to answer in.`
              : `Claude writes about five ${LANGUAGES[language].name} words to teach in that scene, and a voice records the lesson with spaces for you to answer in.`}
          </Help>
          <Help>It takes about a minute, and the spoken parts cost a few cents.</Help>
        </View>
      </SheetScroll>
    </Screen>
  );
}
