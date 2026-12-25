import React, { useEffect, useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { studyDayKey } from '../core/day';
import type { DeckRow } from '../core/deckTree';
import { failureText } from '../core/failure';
import { freshKept, languagesWithCards, languageWeeks, type LanguageWeek } from '../core/maintaining';
import { answersFrom } from '../core/stats';
import { shiftWeek, studyWeekStart, weekRange } from '../core/week';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { useApp } from './AppContext';
import { Figure } from './Figure';
import { Form, Unread } from './Ghost';
import { Divider, ErrorNote, Group, Help, Loading, Screen, Section, SECTION_GAP, Segments, Text } from './kit';
import { SheetScroll } from './SheetScroll';
import { saveMaintaining, useMaintaining } from './maintainingPref';
import { space, type, useTheme } from './theme';
import { easyTextsOn, usePlan } from './useMaintainedText';

type Choice = 'learning' | 'maintaining';

/** Rows to draw while the decks themselves are still being read. */
const SAMPLE_LANGUAGES: Language[] = ['es', 'ru', 'th'];

/** Wide enough for both words of the control at its own size, which doesn't follow the system's text size. */
const CONTROL = 208;
/** From this text size the control goes under the language's name, which otherwise breaks inside a word. */
const STACK_FROM = 1.25;

const plural = (n: number, one: string, many: string) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/**
 * Settings, Decks and cards, Languages (src/core/maintaining.ts): each language with cards, set to Learning or
 * Maintaining, with what it took last week, and what the choices would have left of that week's new cards. Saving
 * counts the decks again, so the Decks tab, Today and Review follow at once.
 */
export function Languages({ repo, decks, onChanged }: { repo: Repo & AnkiLink; decks: DeckRow[]; onChanged: () => Promise<void> }) {
  const { reader } = useApp();
  const maintaining = useMaintaining();
  const plan = usePlan();
  const languages = useMemo(() => languagesWithCards(decks), [decks]);
  const [week, setWeek] = useState<{ range: string; weeks: LanguageWeek[]; dayStartsAtHour: number } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  // The choice being saved, shown at once.
  const [saving, setSaving] = useState<{ language: Language; to: Choice } | null>(null);
  // The same languages keep the same week, so a choice, which counts the decks again, doesn't read it again.
  const key = languages.join();

  useEffect(() => {
    let live = true;
    setLoadError(null);
    (async () => {
      await reviewWrites.idle();
      const { dayStartsAtHour } = await repo.collectionSettings();
      const start = shiftWeek(studyWeekStart(new Date(), dayStartsAtHour), -1, dayStartsAtHour);
      const [notes, cards, reviews, revlog] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listReviews(start), repo.ankiReviewLog(start)]);
      if (!live) return;
      const deckOfNote = new Map(notes.map((n) => [n.id, n.deck]));
      const deckOfCard = new Map(cards.map((c) => [c.id, deckOfNote.get(c.noteId)]));
      const weeks = languageWeeks({ answers: answersFrom({ revlog, reviews, cards }), deckOf: (id) => deckOfCard.get(id), languages, start, dayStartsAtHour });
      setWeek({ range: weekRange(start), weeks, dayStartsAtHour });
    })().catch((e) => { if (live) setLoadError(failureText(e, { what: "Couldn't read last week.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, key, attempt]); // eslint-disable-line react-hooks/exhaustive-deps -- `key` is the languages

  const choose = async (language: Language, to: Choice) => {
    if (saving || !week) return;
    setSaving({ language, to });
    setProblem(null);
    try {
      await saveMaintaining(repo, language, to === 'maintaining' ? studyDayKey(new Date(), week.dayStartsAtHour) : null);
      onChanged().catch(() => undefined);
    } catch (e) {
      setProblem(failureText(e, { what: `Couldn't change ${LANGUAGES[language].name}.`, next: 'Try again.' }));
    } finally {
      setSaving(null);
    }
  };

  const choiceOf = (language: Language): Choice => (saving?.language === language ? saving.to : maintaining?.has(language) ? 'maintaining' : 'learning');
  const learning = languages.filter((l) => choiceOf(l) === 'learning').length;
  const loading = !week || !maintaining;
  const fresh = loading ? { kept: 40, all: 60 } : freshKept(week.weeks, maintaining);
  // Last week's order isn't known yet, so while it's read the languages are only counted.
  const rows = loading ? (languages.length ? languages : SAMPLE_LANGUAGES).map((language) => ({ language, minutes: 45, fresh: 20 })) : week.weeks;

  return (
    <Screen title="Languages">
      {loading && loadError ? <Loading error={loadError} onRetry={() => setAttempt((n) => n + 1)} /> : (
        <SheetScroll gap={SECTION_GAP}>
          {!loading && !languages.length ? (
            <Help>No deck here is named after a language yet. Name one after it, e.g. Thai or Polski, and it shows up here.</Help>
          ) : (
            <Form loading={loading} gap={SECTION_GAP}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: space.l, rowGap: space.m }}>
                <Figure value={`${learning} of ${languages.length}`} label={languages.length === 1 ? 'language learning' : 'languages learning'} style={{ flex: 1, minWidth: 120 }} />
                {fresh.all ? <Figure value={`${fresh.kept.toLocaleString()} of ${fresh.all.toLocaleString()}`} label="of last week's new cards would still have come" style={{ flex: 1, minWidth: 120 }} /> : null}
              </View>
              {problem ? <ErrorNote message={problem} /> : null}
              <Section
                title={`Last week, ${week?.range ?? weekRange(new Date())}`}
                unread={loading}
                footer={(
                  <Help>
                    {`Maintaining stops new cards${reader.settings?.daily_tasks ? ', new skill cards and daily reading tasks' : ' and new skill cards'}. Reviews go on as they are${easyTextsOn(reader.api, plan) ? ', and an easy text comes every two weeks' : ''}. Today's plan only picks from the languages you're learning. You can switch back at any time.`}
                  </Help>
                )}
              >
                <Group accessibilityRole="list">
                  {rows.map((w, i) => (
                    <LanguageRow key={w.language} week={w} first={i === 0} choice={choiceOf(w.language)} onChoose={(to) => void choose(w.language, to)} />
                  ))}
                </Group>
              </Section>
            </Form>
          )}
        </SheetScroll>
      )}
    </Screen>
  );
}

function LanguageRow({ week, first, choice, onChoose }: { week: LanguageWeek; first: boolean; choice: Choice; onChoose: (to: Choice) => void }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale >= STACK_FROM;
  const { name } = LANGUAGES[week.language];
  const facts = { ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] } as const;
  return (
    <View style={{ flexDirection: stacked ? 'column' : 'row', alignItems: stacked ? 'stretch' : 'center', gap: space.s, paddingVertical: space.m, paddingLeft: space.l, paddingRight: space.m }}>
      {first ? null : <Divider inset={space.l} />}
      <View style={stacked ? undefined : { flex: 1 }}>
        <Unread>
          <Text style={{ ...type.body, color: c.text }}>{name}</Text>
          <Text style={facts}>{`${week.minutes.toLocaleString()} min on cards`}</Text>
          <Text style={facts}>{plural(week.fresh, 'new card', 'new cards')}</Text>
        </Unread>
      </View>
      <Segments<Choice>
        style={stacked ? undefined : { width: CONTROL }}
        options={[
          { value: 'learning', label: 'Learning', accessibilityLabel: `${name}: Learning` },
          { value: 'maintaining', label: 'Maintaining', accessibilityLabel: `${name}: Maintaining` },
        ]}
        value={choice}
        onChange={(to) => { if (to !== choice) onChoose(to); }}
      />
    </View>
  );
}
