import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { failureText } from '../core/failure';
import type { Api, AudioLesson, Language } from '../reader/api';
import { loadNarrator } from '../reader/lessonStorage';
import { POLL_MS } from '../reader/lessons';
import { lessonPhrases, unitLesson } from '../tools/courseCard';
import type { UnitProgress } from '../tools/courses';
import { loadParticle } from './speakerPref';

/**
 * Read & Listen's audio lessons in a course's language, for a unit's lesson (Today's course card and Today's plan): read
 * as the screen comes into view, and again while the unit's is being made. `make` asks for the unit's, on its scene from
 * its words. `lessons` is undefined while they're read and null without Read & Listen; `asked` is true once the first
 * read has answered or failed, so the plan doesn't wait on a server that can't be reached. `unitOf` says which unit, given
 * the lessons, since Today's plan takes the first unit whose lesson isn't heard; `unit` is the one it said.
 */
export function useUnitLessons(api: Api | null, language: Language | null, unitOf: (lessons: AudioLesson[] | null | undefined) => UnitProgress | undefined) {
  // Kept with the language they're of, so a change of language doesn't show the last one's for a moment.
  const [got, setGot] = useState<{ language: Language; lessons: AudioLesson[] | undefined }>();
  const [making, setMaking] = useState(false);
  const asking = useRef(false);
  const read = useCallback(() => {
    if (!api || !language) return;
    api.lessons(language).then(
      (r) => setGot({ language, lessons: r.lessons }),
      () => setGot((was) => (was?.language === language ? was : { language, lessons: undefined })),
    );
  }, [api, language]);
  useFocusEffect(read);
  const lessons = !api ? null : got && got.language === language ? got.lessons : undefined;
  const unit = unitOf(lessons);
  const waiting = !!unit && !!lessons && unitLesson(unit, lessons)?.state === 'making';
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(read, POLL_MS);
    return () => clearInterval(t);
  }, [waiting, read]);
  const make = async () => {
    if (!api || !language || !unit || asking.current) return;
    asking.current = true;
    setMaking(true);
    try {
      const [narrator, particle] = await Promise.all([loadNarrator(), loadParticle()]);
      const phrases = lessonPhrases(unit);
      // With none of the unit's words in the deck yet, the lesson picks its own for the scene.
      await api.makeLesson(language, unit.unit.scene, narrator || undefined, language === 'th' ? particle : undefined, phrases.length ? phrases : undefined);
      read();
    } catch (e) {
      Alert.alert("Couldn't ask for the lesson", failureText(e, { next: 'Try again.' }));
    } finally {
      asking.current = false;
      setMaking(false);
    }
  };
  return {
    lessons,
    unit,
    asked: !api || (!!got && got.language === language),
    making,
    make: () => void make(),
  };
}
