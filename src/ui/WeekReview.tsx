import React, { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import { readerLanguageOf } from '../core/leechHint';
import { paramsForDeck } from '../core/scheduler';
import { SERVER_SETTING } from '../core/serverCopy';
import { isSkillNote } from '../core/skillTag';
import { answersFrom, type Answer } from '../core/stats';
import type { Card as CardRow, DeckParams, Note } from '../core/types';
import {
  activeFocus, cardWeek, focusDrill, formsMisses, serverMisses, missThemes, shiftWeek, studyWeekStart, WEEK_DAYS, weekKey, weekLanguages, type CardWeek, type MissTheme,
} from '../core/week';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import type { Api, Language, WeekSummary } from '../reader/api';
import { flaggedName, LANGUAGES } from '../reader/languages';
import { FLAG_IMAGES } from './flagImages';
import { Form } from './Ghost';
import { ErrorNote, Help, Screen, SECTION_GAP } from './kit';
import { space } from './theme';
import { sendMisses } from './missSync';
import { SheetScroll } from './SheetScroll';
import { SAMPLE_MS, WeekAnswers, WeekFocus, WeekMisses, WeekTime } from './WeekSections';
import { WeekCardStack, WeekSwitch } from './WeekTop';
import { markWeekSeen, saveWeekFocus, useWeekState } from './weekStorage';

/** What the server times. */
const SERVER_TIMES = ['Reading', 'Listening', 'Speaking'];

/** A week's shape, drawn while the learner's own is read. */
const SAMPLE_WEEK: CardWeek = { learned: 12, started: 20, reviews: 420, passed: 380, answers: 440, days: Array.from({ length: WEEK_DAYS }, () => 0), takenMs: SAMPLE_MS, misses: new Map() };
const SAMPLE_THEMES: MissTheme[] = [10, 7, 14, 9, 12].map((n) => ({ key: String(n), label: ghostWords(n), count: 5, sources: ['cards'] }));

type Loaded = { start: Date; current: Date; dayStartsAtHour: number; notes: Map<string, Note>; cards: CardRow[]; answers: Answer[]; practice: Awaited<ReturnType<Repo['listPractice']>>; params: Map<string, DeckParams> };

/**
 * The weekly review (src/core/week.ts): a study week in one language, the week just finished unless
 * an earlier one is picked. Words learned and kept, the days studied, time on cards and (with Read &
 * Listen) reading, listening and speaking, what was missed most, and for the week just finished, the
 * focus Today's plan then offers first. It only reads: nothing here changes a card.
 */
export function WeekReview({ repo, api, decks }: {
  repo: Repo & AnkiLink;
  /** Read & Listen's server, for time read, heard and spoken and the grammar and journal misses; null while it's off. */
  api: Api | null;
  /** Read & Listen's deck for each language, for the focus's forms practice and the desired retention. */
  decks: Partial<Record<Language, string>>;
}) {
  const [weeksBack, setWeeksBack] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Language | null>(null);
  const [server, setServer] = useState<{ key: string; summary: WeekSummary | null; problem: string | null } | null>(null);
  const weekState = useWeekState();
  const loading = !data && !error;

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        await reviewWrites.idle();
        const now = new Date();
        const { dayStartsAtHour } = await repo.collectionSettings();
        const current = studyWeekStart(now, dayStartsAtHour);
        const start = shiftWeek(current, -weeksBack, dayStartsAtHour);
        // A year before the week, so a card that reached a week earlier isn't counted as learned in it.
        const since = shiftWeek(start, -52, dayStartsAtHour);
        const [notes, cards, reviews, revlog, practice, params] = await Promise.all([
          repo.listNotes(), repo.listCards(), repo.listReviews(since), repo.ankiReviewLog(since), repo.listPractice(start), repo.listDeckParams(),
        ]);
        if (!live) return;
        setData({ start, current, dayStartsAtHour, notes: new Map(notes.map((n) => [n.id, n])), cards, answers: answersFrom({ revlog, reviews, cards }), practice, params });
        setError(null);
        if (weeksBack === 1) void markWeekSeen(weekKey(start));
      } catch (e) {
        if (live) setError(failureText(e, { what: "Couldn't read your week.", next: 'Try again.' }));
      }
    })();
    return () => { live = false; };
  }, [repo, weeksBack, attempt]);

  // Each card's language, from its note; skill cards are practice, so they're left out.
  const languageOfCard = useMemo(() => {
    const out = new Map<string, Language>();
    if (!data) return out;
    for (const card of data.cards) {
      const note = data.notes.get(card.noteId);
      const language = note && !isSkillNote(note) ? readerLanguageOf(note) : undefined;
      if (language) out.set(card.id, language);
    }
    return out;
  }, [data]);

  const end = data ? shiftWeek(data.start, 1, data.dayStartsAtHour) : null;
  const languages = useMemo(
    () => (data && end ? weekLanguages(data.answers, (id) => languageOfCard.get(id), data.start, end).map((l) => l.language as Language) : []),
    [data, end?.getTime(), languageOfCard], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const language = picked && languages.includes(picked) ? picked : languages[0] ?? null;

  // The server's side of the week, asked again for another week or language.
  const serverKey = data && language ? `${language}|${weekKey(data.start)}` : null;
  useEffect(() => {
    if (!api || !data || !language || !serverKey || server?.key === serverKey) return;
    let live = true;
    // This phone's misses first, so the week has them alongside the other devices'.
    sendMisses(api, repo).then(() => api.week(language, data.start)).then(
      (summary) => { if (live) setServer({ key: serverKey, summary, problem: null }); },
      (e: unknown) => { if (live) setServer({ key: serverKey, summary: null, problem: failureText(e, { what: "Couldn't reach your server for the week's reading, listening and speaking.", next: 'Try again later.' }) }); },
    );
    return () => { live = false; };
  }, [api, data, language, serverKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // This week's answer: another week's or language's problem isn't this one's.
  const answer = server?.key === serverKey ? server : null;
  const summary = answer?.summary ?? null;

  const week = useMemo(() => {
    if (!data || !language) return null;
    const cardIds = new Set([...languageOfCard].filter(([, l]) => l === language).map(([id]) => id));
    return cardWeek({ answers: data.answers, cardIds, start: data.start, dayStartsAtHour: data.dayStartsAtHour });
  }, [data, language, languageOfCard]);
  const themes = useMemo(() => {
    if (!data || !language || !week || !end) return [];
    const mine = (noteId: string) => { const n = data.notes.get(noteId); return !!n && readerLanguageOf(n) === language; };
    // The server's count of the reasons given on Again and Forms practice misses has every device's; this phone's own is the fallback.
    const fromServer = summary ? serverMisses(summary.misses) : null;
    return missThemes({
      cards: fromServer?.cards ?? week.misses,
      forms: fromServer?.forms ?? formsMisses(data.practice, mine, data.start, end),
      grammar: summary?.grammar ?? [],
      journal: summary?.journal ?? [],
      // Missing from an older server.
      situations: summary?.situations ?? [],
      sentences: summary?.sentences ?? [],
      talk: summary?.talk ?? [],
      replies: summary?.replies ?? [],
    });
  }, [data, language, week, end?.getTime(), summary]); // eslint-disable-line react-hooks/exhaustive-deps

  const deck = language ? decks[language] : undefined;
  const target = deck && data ? paramsForDeck(deck, data.params)?.desiredRetention : undefined;
  const latest = weeksBack === 1;
  const thisWeek = data ? weekKey(data.current) : '';
  const focus = language && weekState ? activeFocus(weekState.focuses, language, thisWeek) : null;
  const choices = latest && language ? themes.filter((t) => focusDrill(t.key, language, deck)).slice(0, 3) : [];
  const choose = (key: string | null, label: string) => {
    if (!language) return;
    void saveWeekFocus(repo, language, key ? { key, label, week: thisWeek } : null, thisWeek);
  };

  const times = week ? [
    { label: 'Cards', ms: week.takenMs },
    ...(summary ? [
      { label: SERVER_TIMES[0], ms: summary.reading_seconds * 1000 },
      { label: SERVER_TIMES[1], ms: summary.listening_seconds * 1000 },
      { label: SERVER_TIMES[2], ms: summary.speaking_seconds * 1000 },
    ] : []),
  ] : [];
  const timesNote = api ? answer?.problem ?? null : `Reading, listening and speaking time show once your server is on (${SERVER_SETTING}).`;

  return (
    <Screen
      title="Your week"
      largeTitle={false}
      toolbar={language && languages.length > 1 ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon={FLAG_IMAGES[language]} iconRenderingMode="original" accessibilityLabel={`Language: ${LANGUAGES[language].name}. Change the language`}>
            {languages.map((l) => (
              <Stack.Toolbar.MenuAction key={l} isOn={l === language} onPress={() => setPicked(l)}>{flaggedName(l)}</Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : undefined}
    >
      <SheetScroll
        gap={SECTION_GAP}
        top={(
          <View style={{ gap: space.m }}>
            <WeekSwitch
              start={data?.start}
              language={language ? LANGUAGES[language].name : null}
              latest={latest}
              onBefore={() => setWeeksBack((n) => n + 1)}
              onAfter={() => setWeeksBack((n) => Math.max(1, n - 1))}
            />
            {error ? <ErrorNote message={error} onRetry={() => setAttempt((n) => n + 1)} /> : null}
            {week || loading ? <Form loading={loading} gap={0}><WeekCardStack week={week ?? SAMPLE_WEEK} target={target} /></Form> : null}
          </View>
        )}
      >
        {loading ? (
          <Form loading gap={SECTION_GAP}>
            <WeekAnswers week={SAMPLE_WEEK} />
            <WeekTime times={['Cards', ...(api ? SERVER_TIMES : [])].map((label) => ({ label, ms: SAMPLE_MS }))} note={timesNote} waiting={[]} />
            <WeekMisses themes={SAMPLE_THEMES} server={!!api} />
            {latest ? <WeekFocus choices={SAMPLE_THEMES.slice(0, 3)} chosen={null} onChoose={nothing} /> : null}
          </Form>
        ) : !data ? null : !language || !week ? (
          <Help>No cards were studied this week.</Help>
        ) : (
          <>
            <WeekAnswers week={week} />
            <WeekTime times={times} note={timesNote} waiting={api && !answer ? SERVER_TIMES : []} />
            <WeekMisses themes={themes} server={!!api} />
            {latest ? <WeekFocus choices={choices} chosen={focus?.key ?? null} onChoose={choose} /> : null}
          </>
        )}
      </SheetScroll>
    </Screen>
  );
}
