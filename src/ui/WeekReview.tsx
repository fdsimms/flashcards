import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Stack } from 'expo-router';
import { failureText } from '../core/failure';
import { readerLanguageOf } from '../core/leechHint';
import { paramsForDeck } from '../core/scheduler';
import { isSkillNote } from '../core/skillTag';
import { answersFrom, durationText, type Answer } from '../core/stats';
import type { Card as CardRow, DeckParams, Note } from '../core/types';
import {
  activeFocus, cardWeek, focusDrill, formsMisses, serverMisses, keptShare, missThemes, shiftWeek, sourcesText, studyWeekStart, weekKey, weekLanguages, weekRange, WEEK_DAYS,
} from '../core/week';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import type { Api, Language, WeekSummary } from '../reader/api';
import { flaggedName, LANGUAGES } from '../reader/languages';
import { FLAG_IMAGES } from './flagImages';
import { Figure } from './Figure';
import { haptic } from './haptics';
import { Card, Divider, ErrorNote, Group, Help, Icon, Loading, Meter, Screen, Tappable, Text } from './kit';
import { radius, readable, space, type, useTheme } from './theme';
import { sendMisses } from './missSync';
import { markWeekSeen, saveWeekFocus, useWeekState } from './weekStorage';

type Loaded = { start: Date; current: Date; dayStartsAtHour: number; notes: Map<string, Note>; cards: CardRow[]; answers: Answer[]; practice: Awaited<ReturnType<Repo['listPractice']>>; params: Map<string, DeckParams> };

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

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
  const c = useTheme();
  const [weeksBack, setWeeksBack] = useState(1);
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<Language | null>(null);
  const [server, setServer] = useState<{ key: string; summary: WeekSummary | null; problem: string | null } | null>(null);
  const weekState = useWeekState();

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
  }, [repo, weeksBack]);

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
      (e: unknown) => { if (live) setServer({ key: serverKey, summary: null, problem: failureText(e, { what: "Couldn't reach Read & Listen for the week's reading, listening and speaking.", next: 'Try again later.' }) }); },
    );
    return () => { live = false; };
  }, [api, data, language, serverKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const summary = server?.key === serverKey ? server.summary : null;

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
    });
  }, [data, language, week, end?.getTime(), summary]); // eslint-disable-line react-hooks/exhaustive-deps

  const deck = language ? decks[language] : undefined;
  const target = deck && data ? paramsForDeck(deck, data.params)?.desiredRetention : undefined;
  const latest = weeksBack === 1;
  const thisWeek = data ? weekKey(data.current) : '';
  const focus = language && weekState ? activeFocus(weekState.focuses, language, thisWeek) : null;
  const choices = latest && language ? themes.filter((t) => focusDrill(t.key, language, deck)).slice(0, 3) : [];
  const choose = (key: string | null, label = '') => {
    if (!language) return;
    haptic.tap();
    void saveWeekFocus(repo, language, key ? { key, label, week: thisWeek } : null);
  };

  const kept = week ? keptShare(week) : null;
  const times = week ? [
    { label: 'Cards', ms: week.takenMs },
    ...(summary ? [
      { label: 'Reading', ms: summary.reading_seconds * 1000 },
      { label: 'Listening', ms: summary.listening_seconds * 1000 },
      { label: 'Speaking', ms: summary.speaking_seconds * 1000 },
    ] : []),
  ] : [];
  const longest = Math.max(1, ...times.map((t) => t.ms));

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
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.xl, gap: space.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Tappable onPress={() => setWeeksBack((n) => n + 1)} accessibilityRole="button" accessibilityLabel="The week before" style={{ padding: space.s }}>
            <Icon name="chevron.left" size={15} color={c.accentInk} />
          </Tappable>
          <View accessible style={{ flex: 1, alignItems: 'center' }}>
            <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, textAlign: 'center' }}>{data ? weekRange(data.start) : ' '}</Text>
            {/* Held open while the week loads, so what's under it doesn't move. */}
            {!data || language ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{data && language ? LANGUAGES[language].name : ' '}</Text> : null}
          </View>
          <Tappable onPress={() => setWeeksBack((n) => Math.max(1, n - 1))} disabled={latest} accessibilityRole="button" accessibilityLabel="The week after" style={{ padding: space.s, opacity: latest ? 0.3 : 1 }}>
            <Icon name="chevron.right" size={15} color={c.accentInk} />
          </Tappable>
        </View>
        {error ? <ErrorNote message={error} /> : null}
        {!data ? (error ? null : <Loading />) : !language || !week ? (
          <Help>No cards were studied this week.</Help>
        ) : (
          <>
            <Card style={{ gap: space.m }}>
              <Text style={{ ...type.overline, color: c.textTertiary }}>WORDS</Text>
              <View style={{ flexDirection: 'row', gap: space.xl }}>
                <Figure value={week.learned} label="learned (reached a week)" />
                <Figure value={kept === null ? '–' : `${Math.round(kept * 100)}%`} label={target ? `kept (aim ${Math.round(target * 100)}%)` : 'kept (reviews passed)'} />
              </View>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>
                {`${week.started} new ${week.started === 1 ? 'word' : 'words'} started\n${week.reviews} ${week.reviews === 1 ? 'review' : 'reviews'}\nStudied ${week.days.filter((n) => n > 0).length} of ${WEEK_DAYS} days`}
              </Text>
              <View accessible accessibilityLabel={`Studied ${week.days.filter((n) => n > 0).length} of ${WEEK_DAYS} days`} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {week.days.map((n, i) => (
                  <View key={i} style={{ alignItems: 'center', gap: 3 }}>
                    <View style={{ width: 9, height: 9, borderRadius: radius.pill, backgroundColor: n > 0 ? c.good : c.fill }} />
                    <Text style={{ ...type.caption, color: c.textTertiary }}>{LETTERS[i]}</Text>
                  </View>
                ))}
              </View>
            </Card>
            <Card style={{ gap: space.s }}>
              <Text style={{ ...type.overline, color: c.textTertiary }}>TIME</Text>
              {times.map((t) => (
                <View key={t.label} style={{ gap: 4 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text style={{ ...type.subhead, color: c.text }}>{t.label}</Text>
                    <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{durationText(t.ms)}</Text>
                  </View>
                  <Meter value={t.ms / longest} color={c.accent} label={`${t.label}: ${durationText(t.ms)}`} />
                </View>
              ))}
              {summary ? null : <Help>{api ? (server?.problem ?? 'Asking Read & Listen for the rest.') : "Reading, listening and speaking time show with Read & Listen on."}</Help>}
            </Card>
            <Card style={{ gap: space.s }}>
              <Text style={{ ...type.overline, color: c.textTertiary }}>MISSED MOST</Text>
              {themes.length ? themes.slice(0, 5).map((t) => (
                <View key={t.key} style={{ gap: 2 }}>
                  <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{t.label}</Text>
                  <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${t.count} ${t.count === 1 ? 'miss' : 'misses'} in ${sourcesText(t.sources)}`}</Text>
                </View>
              )) : <Text style={{ ...type.subhead, color: c.textSecondary }}>Nothing marked as missed this week.</Text>}
              <Help>From the reasons you gave on Again, forms practice{api ? ', grammar drills, your journal, Situations, Sentences and One-minute talk' : ''}.</Help>
            </Card>
            {latest ? (
              <Card style={{ gap: space.s }}>
                <Text style={{ ...type.overline, color: c.textTertiary }}>FOCUS FOR THIS WEEK</Text>
                {choices.length ? (
                  <Group>
                    {[...choices.map((t) => ({ key: t.key as string | null, label: t.label })), { key: null, label: 'No focus' }].map((o, i) => {
                      const on = o.key === null ? !focus : focus?.key === o.key;
                      return (
                        <Tappable
                          key={o.key ?? 'none'}
                          onPress={() => choose(o.key, o.label)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: on }}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.m }}
                        >
                          {i === 0 ? null : <Divider inset={space.m} />}
                          <View style={{ flex: 1, gap: 2 }}>
                            <Text style={{ ...type.subhead, color: c.text }}>{o.label}</Text>
                            {i === 0 && o.key ? <Text style={{ ...type.footnote, color: c.textSecondary }}>Suggested: missed most</Text> : null}
                          </View>
                          {on ? <Icon name="checkmark" size={14} color={c.accentInk} weight="bold" /> : null}
                        </Tappable>
                      );
                    })}
                  </Group>
                ) : <Text style={{ ...type.subhead, color: c.textSecondary }}>Nothing missed this week has a drill to focus on.</Text>}
                <Help>{"Today's plan offers the focus's drill first each day this week. It changes what's offered, never a card's schedule."}</Help>
              </Card>
            ) : null}
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
