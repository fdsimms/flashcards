import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { NoteStore } from '../../anki/noteService';
import { cramLessonPhrases, LESSON_MAX_WORDS, lessonIsCurrent, talkScene, type Cram, type CramClock } from '../../core/cram';
import { failureText, Refusal } from '../../core/failure';
import type { Note } from '../../core/types';
import type { Api, AudioLesson, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { loadNarrator } from '../../reader/lessonStorage';
import { loadParticle } from '../speakerPref';
import { lessonDetail, lessonsOffered, POLL_MS, stageSteps } from '../../reader/lessons';
import { connection, useBackOnline } from '../connection';
import { haptic } from '../haptics';
import { NavRow } from '../kit';
import { cramsNow, saveCram, useCramClock } from '../useCrams';
import { studyDayKey } from '../../core/day';
import { NEEDS_LANGUAGE, USES_SERVER } from '../../core/serverCopy';

/**
 * Listen, on a cram's page: an audio lesson from Read & Listen made from the cram's talking points
 * (your questions and answers), its phrases and its words, the shakiest first (`cramLessonPhrases`; each asked in
 * English, a pause to answer, then the native voice), set in its talking point or what it's for
 * (`talkScene`), to play with the screen locked.
 * Made once on a tap and kept in the cram; asked for again while it's being made; made again on a
 * tap once the words have changed. Off, with the reason, when Read & Listen is off or doesn't make
 * lessons in the cram's language (`canListen`). Opening it marks the cram listened to today (`listenedOn`).
 */
export function CramListen({ repo, api, cram, notes, language, first }: { repo: NoteStore; api: Api | null; cram: Cram; notes: Note[]; language?: Language; first?: boolean }) {
  const router = useRouter();
  const clock = useCramClock(repo);
  const { dayStartsAtHour } = clock;
  // The lesson as last read, for the id it was read for (null: the server has no lesson by that id).
  const [read, setRead] = useState<{ id: number; lesson: AudioLesson | null } | null>(null);
  const [unread, setUnread] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const planned = language ? cramLessonPhrases(cram, notes, language, clock) : { phrases: [], noteIds: [], lines: [] };
  const phrases = planned.phrases;
  const current = lessonIsCurrent(cram, planned.noteIds, planned.lines);
  const lessonId = cram.lesson?.id;
  const lesson = read && read.id === lessonId ? read.lesson : null;
  // It has a lesson, not read yet: offering to make one would ask for (and pay for) a second.
  const waiting = lessonId !== undefined && read?.id !== lessonId;

  const wanted = useRef(lessonId);
  wanted.current = lessonId;
  const load = useCallback(async () => {
    if (!api || !language || lessonId === undefined) return;
    const { lessons } = await api.lessons(language);
    const found = lessons.find((l) => l.id === lessonId);
    // Out of reach, the list is the lessons on this iPhone, so one missing from it may still be on the server.
    if (!found && connection.cantReachHome()) throw new Refusal(connection.offline() ? "You're offline. Try again once you're connected." : "Couldn't reach your server. Tap to try again.");
    if (wanted.current === lessonId) setRead({ id: lessonId, lesson: found ?? null });
  }, [api, language, lessonId]);
  const readLesson = useCallback(() => {
    setUnread(undefined);
    load().catch((e) => { if (wanted.current === lessonId) setUnread(failureText(e, { what: "Couldn't load the lesson.", next: 'Tap to try again.' })); });
  }, [load, lessonId]);
  useEffect(readLesson, [readLesson]);
  useBackOnline(() => { if (waiting) readLesson(); });
  // Asked for again while it's being made, as the lessons list does.
  useEffect(() => {
    if (lesson?.state !== 'making') return undefined;
    const t = setInterval(() => { load().catch(() => undefined); }, POLL_MS);
    return () => clearInterval(t);
  }, [lesson?.state, load]);

  // A second tap before the first is drawn would ask for (and pay for) a second lesson.
  const asking = useRef(false);
  const make = async () => {
    if (!api || !language || asking.current) return;
    asking.current = true;
    haptic.tap();
    setBusy(true);
    setProblem(undefined);
    try {
      const [narrator, particle] = await Promise.all([loadNarrator(), loadParticle()]);
      const id = await api.makeLesson(language, talkScene(cram), narrator || undefined, language === 'th' ? particle : undefined, phrases, cram.register);
      // The cram as it is now: a question or word added while the lesson was asked for isn't lost.
      const now = cramsNow().find((x) => x.id === cram.id) ?? cram;
      await saveCram(repo, { ...now, lesson: { id, noteIds: planned.noteIds, lines: planned.lines } });
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't ask for the lesson.", next: 'Try again.' }));
    } finally {
      asking.current = false;
      setBusy(false);
    }
  };

  const open = () => {
    if (!lesson) return;
    haptic.tap();
    // Listened today: the Next card moves on (`cramNextStep`). A failure to save it only leaves the card asking again.
    const now = cramsNow().find((x) => x.id === cram.id) ?? cram;
    saveCram(repo, { ...now, listenedOn: studyDayKey(new Date(), dayStartsAtHour) }).catch(() => undefined);
    router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(lesson) } });
  };

  const icon = { name: 'headphones' as const };
  if (!api) return <NavRow first={first} icon={icon} label="Listen" detail={USES_SERVER} disabled onPress={() => undefined} />;
  if (!language || !lessonsOffered(language)) {
    return <NavRow first={first} icon={icon} label="Listen" detail={language ? `Audio lessons aren't made in ${LANGUAGES[language].name} yet.` : NEEDS_LANGUAGE} disabled onPress={() => undefined} />;
  }
  if (!phrases.length) return <NavRow first={first} icon={icon} label="Listen" detail="Add words with their meanings first." disabled onPress={() => undefined} />;
  const more = planned.lines.length + notes.length > LESSON_MAX_WORDS ? ` It teaches ${planned.lines.length ? `${planned.lines.length} of your lines and ` : ''}the ${planned.noteIds.length} words you need most.` : '';
  if (problem) return <NavRow first={first} icon={icon} label="Listen" detail={problem} onPress={make} />;
  if (busy) return <NavRow first={first} icon={icon} label="Listen" detail="Asking for the lesson." working disabled onPress={() => undefined} />;
  if (waiting) return unread ? <NavRow first={first} icon={icon} label="Listen" detail={unread} onPress={() => { haptic.tap(); readLesson(); }} /> : <NavRow first={first} icon={icon} label="Listen" loading working disabled onPress={() => undefined} />;
  if (!lesson || lesson.state === 'failed') {
    const why = lesson?.state === 'failed' ? `${lessonDetail(lesson)} Tap to try again.` : `Make an audio lesson from ${planned.lines.length ? `your ${cram.themes?.length && cram.phrases?.length ? 'talking points, phrases' : cram.phrases?.length ? 'phrases' : 'talking points'} and words` : 'these words'}: asked in English, a pause to answer, then the ${LANGUAGES[language].name}.${more}`;
    return <NavRow first={first} icon={icon} label="Listen" detail={why} onPress={make} />;
  }
  if (lesson.state === 'making') return <NavRow first={first} icon={icon} label="Listen" making={stageSteps(lesson.stage)} disabled onPress={() => undefined} />;
  return (
    <NavRow
      first={first}
      icon={icon}
      label="Listen"
      detail={current ? lessonDetail(lesson) : `${lessonDetail(lesson)}\nMade before the words changed.`}
      onPress={open}
      action={current ? undefined : { icon: 'arrow.clockwise', label: 'Make it again with the words as they are now', onPress: make }}
    />
  );
}

/** Whether Listen can make a lesson for the cram: Read & Listen is on, makes lessons in its language, and the cram has something to teach. */
export const canListen = (api: Api | null, cram: Cram, notes: Note[], language: Language | undefined, clock: CramClock): boolean =>
  !!api && !!language && lessonsOffered(language) && cramLessonPhrases(cram, notes, language, clock).phrases.length > 0;
