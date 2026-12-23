import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { cramLanguageOf, isRunning } from '../../core/cram';
import { addedText, addMissedLines, hasMissedLines, lessonButton, missedParam, nextLesson, type MissedLine } from '../../core/cramMissed';
import { failureText } from '../../core/failure';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { useApp } from '../AppContext';
import { haptic } from '../haptics';
import { Button, ErrorNote, Icon, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { cramsNow, saveCram, useCramClock, useCrams } from '../useCrams';

/**
 * Under How it went's corrections: puts the corrected lines on the next cram in the language (src/core/cramMissed.ts),
 * to practice before the lesson and say right at it. With no cram coming up it starts one with the lines on it.
 * They go on the cram as phrases, never as notes. Nothing until the crams are read, or with no line that can go.
 */
export function SituationLesson({ language, lines }: { language: Language; lines: MissedLine[] }) {
  const { repo } = useApp();
  const c = useTheme();
  const router = useRouter();
  const { crams, loaded } = useCrams(repo);
  const { now, dayStartsAtHour } = useCramClock(repo);
  // Only a cram with no language picked is told by its words, so the notes are read only for one of those.
  const [notes, setNotes] = useState<Note[]>();
  const unsure = crams.some((x) => !x.language && isRunning(x, now, dayStartsAtHour));
  useEffect(() => {
    if (!unsure || notes) return;
    let live = true;
    repo.listNotes().then((n) => { if (live) setNotes(n); }, () => { if (live) setNotes([]); });
    return () => { live = false; };
  }, [repo, unsure, notes]);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string>();
  const [problem, setProblem] = useState<string>();
  if (!loaded || (unsure && !notes) || !lines.length) return null;

  const cram = nextLesson(crams, (x) => cramLanguageOf(x, notes ?? []), language, now, dayStartsAtHour);
  const said = done ?? (cram && hasMissedLines(cram, lines) ? addedText(lines.length, 0, cram, now, dayStartsAtHour) : undefined);
  if (said) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <View style={{ paddingTop: 2 }}><Icon name="checkmark" size={16} color={c.goodInk} weight="semibold" /></View>
        <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{said}</Text>
      </View>
    );
  }
  const press = async () => {
    if (busy) return;
    setProblem(undefined);
    if (!cram) {
      router.push({ pathname: '/cram-edit', params: { language, missed: missedParam(lines) } });
      return;
    }
    setBusy(true);
    try {
      // As it is now: a save since it was read (from its own page, or synced in) is newer.
      const { cram: next, full } = addMissedLines(cramsNow().find((x) => x.id === cram.id) ?? cram, lines);
      await saveCram(repo, next);
      haptic.success();
      if (full) setDone(addedText(lines.length, full, next, now, dayStartsAtHour));
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't add the lines to your lesson.", next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: space.s }}>
      {problem ? <ErrorNote message={problem} /> : null}
      <Button variant="secondary" {...lessonButton(lines.length, cram, now, dayStartsAtHour)} busy={busy} onPress={() => void press()} />
    </View>
  );
}
