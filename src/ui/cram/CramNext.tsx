import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { cramStepText, lessonPhrases, practiceOrder, preparedLines, talkScene, type Cram, type CramClock, type CramStep } from '../../core/cram';
import { studyDayKey } from '../../core/day';
import { ghostWords, nothing } from '../../core/ghost';
import type { Note } from '../../core/types';
import type { Api, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { rehearsalParams } from '../../reader/situations';
import { Real, Unread } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Group, Help, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { DECKS_PATH } from '../tabPaths';
import { cramsNow, saveCram, useCramClock } from '../useCrams';
import { CramListen } from './CramListen';
import { CramReadinessMeter } from './CramReadiness';
import { markDeckTap } from '../useAnswerTiming';

/**
 * A cram's Next card: the one thing `cramNextStep` asks for today, in `cramStepText`'s words, with its
 * button. Listen's own row is its button, since it makes the lesson, shows it being made and opens it.
 * Its page shows it at the top, on a pile of cards, and Today's card for the cram shows the same, so both say the same thing.
 * On paper in both places.
 */
export function CramNext({ repo, api, cram, notes, language, step, dayStartsAtHour, startDeck, onPage, children }: {
  repo: NoteStore;
  api: Api | null;
  cram: Cram;
  /** The cram's words. */
  notes: Note[];
  language: Language | undefined;
  step: CramStep;
  dayStartsAtHour: number;
  /** The deck the Start step opens (`CramStarting.deck`), or undefined with none to open. Required, so every caller decides. */
  startDeck: string | undefined;
  /** Shown on the cram's own page. Elsewhere (Today), planning opens over the page, so its steps return there as they do from the page. */
  onPage: boolean;
  /** What goes over the button: how much is ready, on the cram's own page. */
  children?: React.ReactNode;
}) {
  const c = useTheme();
  const router = useRouter();
  const ids = notes.map((n) => n.id);
  const clock = useCramClock(repo);
  const text = cramStepText(step, cram, ids, language ? LANGUAGES[language].name : undefined, clock);
  const go = (pathname: string) => { haptic.tap(); router.push({ pathname: pathname as never, params: { id: cram.id } }); };
  const primary = (): void => {
    switch (step.kind) {
      case 'plan':
        if (!onPage) router.push({ pathname: '/cram', params: { id: cram.id } });
        go(api ? '/cram-say' : '/cram-plan-words');
        return;
      case 'start': haptic.tap(); if (startDeck) markDeckTap(); router.push(startDeck ? { pathname: '/review', params: { deck: startDeck } } : DECKS_PATH); return;
      case 'practice': go('/cram-round'); return;
      case 'rehearse': if (language) openRehearsal(router, repo, cram, notes, language, clock); return;
      case 'lesson': case 'finish': go('/cram-lesson'); return;
      default: return;
    }
  };
  return (
    <>
      {onPage ? (
        <View style={{ gap: space.xs }}>
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>Next</Text>
          <Text accessibilityRole="header" style={{ ...type.title, color: c.text }}>{text.headline}</Text>
          <Help>{text.help}</Help>
        </View>
      ) : (
        <>
          <Text style={{ ...type.headline, color: c.text }}>{text.headline}</Text>
          <Help>{text.help}</Help>
        </>
      )}
      {children}
      {step.kind === 'listen' ? <Group><CramListen repo={repo} api={api} cram={cram} notes={notes} language={language} first /></Group> : null}
      {text.action ? <Button label={text.action} onPress={primary} /> : null}
      {text.secondary ? <Button variant="secondary" label={text.secondary} onPress={() => go('/cram-round')} /> : null}
    </>
  );
}

/** The Next card while the cram's words are read, which its step is worked out from. In a `Form` or a `Ghost`. */
export function CramNextSkeleton({ onPage }: { onPage: boolean }) {
  const c = useTheme();
  const said = (
    <Unread>
      <Text style={{ ...(onPage ? type.title : type.headline), color: c.text }}>{ghostWords(onPage ? 22 : 28)}</Text>
      <Help>{ghostWords(78)}</Help>
    </Unread>
  );
  return (
    <>
      {onPage ? (
        <View style={{ gap: space.xs }}>
          <Real><Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>Next</Text></Real>
          {said}
        </View>
      ) : said}
      {onPage ? <Unread><CramReadinessMeter readiness={{ unit: 'word', total: 12, solid: 6, toPractice: 6, unseen: 0 }} /></Unread> : null}
      <Button unread label="Practice" onPress={nothing} />
    </>
  );
}

/**
 * Rehearse: Situations with Claude as the person you're talking with, set in the cram's talking point (`talkScene`), working in
 * its words shakiest first and steering by what was prepared (`preparedLines`). Marks the cram rehearsed
 * today (`rehearsedOn`), so the Next card moves on; a failure to save that only leaves the card asking again.
 */
export function openRehearsal(router: ReturnType<typeof useRouter>, repo: NoteStore, cram: Cram, notes: Note[], language: Language, clock: CramClock): void {
  haptic.tap();
  const now = cramsNow().find((x) => x.id === cram.id) ?? cram;
  saveCram(repo, { ...now, rehearsedOn: studyDayKey(new Date(), clock.dayStartsAtHour) }).catch(() => undefined);
  const words = lessonPhrases(practiceOrder(cram, notes, clock), language);
  router.push({ pathname: '/tool', params: rehearsalParams(language, talkScene(cram), words, cram.register, preparedLines(cram)) });
}
