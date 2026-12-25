import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { failureText } from '../core/failure';
import type { Api, AudioLesson, Language } from '../reader/api';
import { loadNarrator } from '../reader/lessonStorage';
import { POLL_MS } from '../reader/lessons';
import { lessonLine, lessonPhrases, unitLesson } from '../tools/courseCard';
import type { UnitProgress } from '../tools/courses';
import { loadParticle } from './speakerPref';

/**
 * A course unit's audio lesson, for its Practice row (CoursePractice.tsx): the lessons in the course's language, read as
 * the screen comes into view, and again while the unit's is being made. `open` plays the unit's when there is one, and
 * otherwise asks for it, on its scene from its words. `line` says where it has got to once it's been asked for.
 */
export function useUnitLessons(api: Api | null, language: Language, unit: UnitProgress | undefined): { line: string | undefined; open: () => void } {
  const router = useRouter();
  // Kept with the language they're of, so a change of language doesn't show the last one's for a moment.
  const [got, setGot] = useState<{ language: Language; lessons: AudioLesson[] }>();
  const [making, setMaking] = useState(false);
  const busy = useRef(false);
  const here = useRef(false);
  const read = useCallback(async () => {
    if (!api) return undefined;
    const { lessons } = await api.lessons(language);
    setGot({ language, lessons });
    return lessons;
  }, [api, language]);
  useFocusEffect(useCallback(() => {
    here.current = true;
    read().catch(() => undefined);
    return () => { here.current = false; };
  }, [read]));
  const lessons = got && got.language === language ? got.lessons : undefined;
  const waiting = !!unit && !!lessons && unitLesson(unit, lessons)?.state === 'making';
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => { read().catch(() => undefined); }, POLL_MS);
    return () => clearInterval(t);
  }, [waiting, read]);
  const open = async () => {
    if (!api || !unit || busy.current) return;
    busy.current = true;
    try {
      // Asked for again when the list never came, so a lesson already made isn't made twice.
      const known = lessons ?? await read();
      const lesson = known && unitLesson(unit, known);
      if (!here.current || lesson?.state === 'making') return;
      if (lesson?.state === 'ready') {
        router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(lesson) } });
        return;
      }
      setMaking(true);
      const [narrator, particle] = await Promise.all([loadNarrator(), loadParticle()]);
      const phrases = lessonPhrases(unit);
      // With none of the unit's words in the deck yet, the lesson picks its own for the scene.
      await api.makeLesson(language, unit.unit.scene, narrator || undefined, language === 'th' ? particle : undefined, phrases.length ? phrases : undefined);
      await read().catch(() => undefined);
    } catch (e) {
      Alert.alert("Couldn't ask for the lesson", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      setMaking(false);
    }
  };
  return { line: unit && lessonLine(unit, lessons, making), open: () => void open() };
}
