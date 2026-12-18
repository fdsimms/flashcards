import { Stack, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { showActionSheet } from '../actionSheet';
import {
  cramLanguageOf, cramLines, cramNextStep, cramNotes, cramReadiness, cramStarting, cramTextTopic, daysUntil, finishedCounts, lessonPhrases, fullDate, reviewByDay, isAwaitingFinish, isRunning, lastDayToFinish, lastMissed, pendingRequests, hasPractice, practiceItems, practiceLabel, practiceProgress, stageOf, textWords, withoutCapture, type Cram,
} from '../../core/cram';
import { lineWordsReport, lineWordsToTag } from '../../core/cramLines';
import { cramTextAbout } from '../../core/cramThemes';
import { failureText } from '../../core/failure';
import type { Api, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import type { AppRepo } from '../AppContext';
import { haptic } from '../haptics';
import { Button, Card as Box, ErrorNote, Group, Help, NavRow, PageTitle, Screen, SectionTitle, Text } from '../kit';
import { LoadingRows } from '../Skeleton';
import { leaveScreen } from '../leaveScreen';
import { PRACTICE_PATH } from '../tabPaths';
import { readable, space, type, useTheme } from '../theme';
import { capCramCards, saveCram, setCramTag, useCollection, useCramClock, useCrams } from '../useCrams';
import { StageTrack } from './CramBits';
import { LastLessonSection } from './LastLesson';
import { CramReadinessCard } from './CramReadiness';
import { useCramIntroduced } from './useCramIntroduced';
import { canListen, CramListen } from './CramListen';
import { CramNext, openRehearsal } from './CramNext';
import type { LineStanding } from './CramReadiness';

/**
 * A cram's page, the plan for the day. A track of its four stages (Plan, Prepare, Lesson, Wrap up) and
 * the Next card (`CramNext`): the one thing to do today (`cramNextStep`), the same as its card on Today,
 * with where practice stands under it (`CramReadinessCard`).
 * Then Your plan, what was collected for it, one row each: Talking points, Words and phrases, Questions
 * to ask, and Plan more (planning's steps again). Then More ways to practice: Practice and lesson mode
 * where the Next card isn't showing them, and one row that opens to Listen, Read a text and Rehearse. Once the lesson is over,
 * what was typed in it, to make cards from, and when it finishes by itself if it isn't finished (`autoFinished`).
 * How formal to be and the cram's Anki tag are under Edit. A cram with talking points is practiced by its lines:
 * the readiness card lists them, each with where it stands, and Words in your lines sorts the words they use
 * (`lineWordsReport`). Opening it tags the words its lines use that aren't known yet (`lineWordsToTag`), so they
 * get a review before the day and come first among new cards, like any word of the cram.
 * Opening it also puts any of its reviews scheduled after the day on the day (`capCramCards`), and
 * says so if that fails.
 */
export function CramPage(props: {
  repo: AppRepo;
  id: string;
  readerApi: Api | null;
  /** `own` is what the cram is for (`cramTextTopic`) and what really happened (`cramTextAbout`); without a name the text is on an idea the server suggests. */
  onRead: (language: Language, words: string[], own: { name?: string; about?: string }) => void;
}) {
  const { repo, id } = props;
  const c = useTheme();
  const router = useRouter();
  const { crams, loaded } = useCrams(repo);
  const { now, dayStartsAtHour: H } = useCramClock(repo);
  const collection = useCollection(repo);
  const cram = crams.find((x) => x.id === id);
  const notes = useMemo(() => (cram ? cramNotes(cram, collection.notes) : []), [cram, collection.notes]);
  const introduced = useCramIntroduced(repo, collection.cards, now, H);
  const [capProblem, setCapProblem] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [tagProblem, setTagProblem] = useState<string>();
  const [showOther, setShowOther] = useState(false);
  const lines = useMemo(() => (cram ? cramLines(cram) : []), [cram]);
  const lineLanguage = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const byLine = !!cram && practiceItems(cram, []).unit === 'line';
  const report = useMemo(
    () => (cram && byLine && lineLanguage ? lineWordsReport({ cram, lines, notes: collection.notes, cards: collection.cards, language: lineLanguage }) : undefined),
    [cram, byLine, lines, lineLanguage, collection.notes, collection.cards],
  );
  const toTag = cram && report && isRunning(cram, now, H) ? lineWordsToTag(cram, report) : [];
  const toTagKey = toTag.join(',');

  // A cram deleted from its sheet: nothing left to show, so back to where crams are listed.
  useEffect(() => { if (loaded && !cram) leaveScreen(router, PRACTICE_PATH); }, [loaded, cram]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    capCramCards(repo).then(
      () => setCapProblem(undefined),
      (e) => setCapProblem(failureText(e, { what: "Couldn't make these words due by the cram's day.", next: 'Sync, then open the cram again.' })),
    );
  }, [repo, notes.length]);
  // The words of the lines not known yet join the cram, once each time the list of them changes.
  useEffect(() => {
    if (!cram || !toTag.length) return;
    setCramTag(repo, cram, toTag, true).then(
      () => setTagProblem(undefined),
      (e) => setTagProblem(failureText(e, { what: "Couldn't add the words of your lines to the cram.", next: 'Sync, then open the cram again.' })),
    );
  }, [repo, toTagKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cram || !collection.loaded) return <Screen><LoadingRows /></Screen>;

  const api = props.readerApi;
  const language = cramLanguageOf(cram, collection.notes);
  const running = isRunning(cram, now, H);
  const over = isAwaitingFinish(cram, now, H);
  const days = daysUntil(cram, now, H);
  const ids = notes.map((n) => n.id);
  const words = language ? textWords(notes, collection.cards, language) : [];
  // What Rehearse works into Situations: the cram's words with their meanings, as an audio lesson takes them.
  const rehearsalWords = language ? lessonPhrases(notes, language) : [];
  const talks = cram.themes ?? [];
  const phrases = cram.phrases ?? [];
  const questions = cram.questions ?? [];
  const pending = pendingRequests(cram, notes);
  const clock = { now, dayStartsAtHour: H };
  const starting = cramStarting(cram, collection.notes, collection.cards, introduced, clock);
  const step = cramNextStep(cram, ids, now, H, { canListen: canListen(api, cram, notes, language, clock), canRehearse: !!api && !!language, newToStart: starting.offered });
  const when = cram.finishedAt ? 'Finished' : over ? 'Over' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`;
  const readerOff = 'Uses Read & Listen. Turn it on in Settings, Read & Listen.';
  const go = (pathname: string, params: Record<string, string> = {}) => { haptic.tap(); router.push({ pathname: pathname as never, params: { id: cram.id, ...params } }); };
  const keep = (next: Cram, what: string) => saveCram(repo, next).catch((e) => setProblem(failureText(e, { what, next: 'Try again.' })));
  const captureMenu = (text: string) => {
    haptic.tap();
    showActionSheet(
      { title: text, options: ['Make a card', 'Remove', 'Cancel'], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
      (i) => {
        if (i === 0) go('/cram-words', { q: text, card: '1' });
        if (i === 1) void keep(withoutCapture(cram, text), "Couldn't change the cram.");
      },
    );
  };
  const listed = cram.finishedAt ? (cram.used?.length ?? 0) + (cram.unused?.length ?? 0) : ids.length;
  const thingsToSay = listed + phrases.length + pending.length;
  const wordsDetail = [
    listed ? `${listed} ${listed === 1 ? 'word' : 'words'}` : '',
    phrases.length ? `${phrases.length} ${phrases.length === 1 ? 'phrase' : 'phrases'}` : '',
    pending.length ? `${pending.length} being written` : '',
  ].filter(Boolean).join('\n') || 'None yet';
  const anything = hasPractice(cram, ids);
  const readiness = cramReadiness(cram, ids, starting.unseen, clock);
  const lineIds = byLine ? lines.map((l) => l.id) : [];
  const ready = new Set(practiceProgress(cram, lineIds, clock).solid);
  const missedLast = lastMissed(cram);
  const lineStandings: LineStanding[] = lines.map((line) => ({ line, state: ready.has(line.id) ? 'ready' : missedLast.has(line.id) ? 'missed' : 'todo' }));
  const lineWordsDetail = report ? [
    report.shaky.length ? `${report.shaky.length} still learning` : '',
    report.notInDeck.length ? `${report.notInDeck.length} not in your deck` : '',
    report.notInLine.length ? `${report.notInLine.length} in no line` : '',
  ].filter(Boolean).join('\n') || 'You know them all' : '';
  const more = !cram.finishedAt && !over;
  const practiceRow = anything && step.kind !== 'practice' && step.kind !== 'done' && !(step.kind === 'lesson' && step.practiceToo) && !(step.kind === 'start' && step.alsoPractice);
  const lessonRow = step.kind !== 'lesson';

  return (
    // No native title: the large one is a single line and cut a long name short, so the name is a heading in the page.
    <Screen
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button accessibilityLabel="Edit the cram" onPress={() => go('/cram-edit')}>Edit</Stack.Toolbar.Button>
        </Stack.Toolbar>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: space.m }}>
        <PageTitle>{cram.name}</PageTitle>
        <View>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{`${when}, ${fullDate(cram)}`}</Text>
          {language ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{LANGUAGES[language].name}</Text> : null}
        </View>
        {cram.finishedAt ? null : <StageTrack stage={stageOf(step)} />}
        <Box style={cram.finishedAt ? undefined : { borderColor: c.accent }}>
          {cram.finishedAt ? (
            <>
              <Text style={{ ...type.headline, color: c.text }}>Finished</Text>
              <Help>{finishedText(cram, crams)}</Help>
            </>
          ) : (
            <>
              <Text style={{ ...type.overline, color: c.accentInk }}>Next</Text>
              <CramNext repo={repo} api={api} cram={cram} notes={notes} language={language} step={step} dayStartsAtHour={H} startDeck={starting.deck} onPage />
            </>
          )}
        </Box>
        {/* Below the Next card, so the one thing to do is first; the lines themselves open behind a tap. */}
        {running && readiness.total ? <CramReadinessCard readiness={readiness} lines={byLine ? lineStandings : []} /> : null}
        {capProblem ? <ErrorNote message={capProblem} /> : null}
        {tagProblem ? <ErrorNote message={tagProblem} /> : null}

        <SectionTitle>Your plan</SectionTitle>
        <Group>
          <NavRow first icon={{ name: 'bubble.left.and.bubble.right', color: c.accent }} label="Talking points" value={String(talks.length)} detail={talks.length ? talks.map((t) => t.title).join(', ') : 'None yet'} onPress={() => go('/cram-talks')} />
          {report && !cram.finishedAt ? (
            <NavRow icon={{ name: 'list.bullet', color: c.accent }} label="Words in your lines" value={String(report.shaky.length + report.known.length)} detail={lineWordsDetail} onPress={() => go('/cram-list')} />
          ) : (
            <NavRow icon={{ name: 'list.bullet', color: c.accent }} label="Words and phrases" value={String(thingsToSay)} detail={wordsDetail} onPress={() => go('/cram-list')} />
          )}
          <NavRow icon={{ name: 'questionmark.circle', color: c.accent }} label={`Questions about ${language ? LANGUAGES[language].name : 'the language'}`} value={String(questions.length)} detail="To ask in the lesson." onPress={() => go('/cram-questions')} />
          {more ? <NavRow icon={{ name: 'sparkles', color: c.accent }} label="Plan more" detail="Talk about something else, or add words." onPress={() => go(api ? '/cram-say' : '/cram-plan-words')} /> : null}
        </Group>

        {cram.lastLesson && !cram.finishedAt ? (
          <LastLessonSection
            last={cram.lastLesson}
            notes={collection.notes}
            language={language}
            onMakeCard={api && language ? (word) => go('/cram-words', { q: word, card: '1' }) : undefined}
          />
        ) : null}
        {cram.lessonNotes ? (
          <>
            <SectionTitle>Lesson notes</SectionTitle>
            <Box><Text selectable style={{ ...type.body, color: c.text }}>{cram.lessonNotes}</Text></Box>
          </>
        ) : null}
        {cram.captured?.length ? (
          <>
            <SectionTitle>From the lesson</SectionTitle>
            <Group>
              {cram.captured.map((text, i) => <NavRow key={text} first={i === 0} label={text} detail="Tap to make a card." onPress={() => captureMenu(text)} />)}
            </Group>
            {api && language && cram.captured.length > 1 ? (
              <Button variant="secondary" label={`Make cards for all ${cram.captured.length}`} onPress={() => go('/cram-cards')} />
            ) : null}
          </>
        ) : null}

        {more ? (
          <>
            <SectionTitle>More ways to practice</SectionTitle>
            <Group>
              {practiceRow ? (
                <NavRow first icon={{ name: 'checkmark.circle', color: c.accent }} label={practiceLabel(cram, ids, { now, dayStartsAtHour: H })} detail={byLine ? 'Lines you miss come first.' : 'Words you miss come first.'} onPress={() => go('/cram-round')} />
              ) : null}
              {lessonRow ? (
                <NavRow first={!practiceRow} icon={{ name: 'calendar', color: c.accent }} label="Lesson" detail="Everything on one screen to check off during the lesson, and a place to jot down new words." onPress={() => go('/cram-lesson')} />
              ) : null}
              {/* Listen, Read a text and Rehearse fold into one row, opened in place so a lesson being made keeps its state. */}
              <NavRow
                first={!practiceRow && !lessonRow}
                icon={{ name: showOther ? 'chevron.up' : 'ellipsis.circle', color: c.accent }}
                label={step.kind === 'listen' ? 'Read or rehearse' : step.kind === 'rehearse' ? 'Listen or read' : 'Listen, read or rehearse'}
                detail={showOther ? undefined : 'Other ways to practice these.'}
                onPress={() => { haptic.tap(); setShowOther(!showOther); }}
              />
              {showOther && step.kind !== 'listen' ? <CramListen repo={repo} api={api} cram={cram} notes={notes} language={language} /> : null}
              {showOther ? (
                <NavRow
                  icon={{ name: 'book', color: c.teal }}
                  label="Read a text"
                  detail={!api ? readerOff : !language ? 'Needs words in a language Read & Listen supports.' : !words.length ? "Needs words you've studied at least once." : 'A short text using some of these words.'}
                  disabled={!api || !language || !words.length}
                  onPress={() => { if (language) { haptic.tap(); props.onRead(language, words, { name: cramTextTopic(cram), about: cramTextAbout(cram) }); } }}
                />
              ) : null}
              {showOther && step.kind !== 'rehearse' ? (
                <NavRow
                  icon={{ name: 'bubble.left.and.bubble.right', color: c.accent }}
                  label="Rehearse"
                  detail={!api ? readerOff : !language ? 'Needs words in a language Read & Listen supports.' : talks.length ? 'Claude asks about your talking points, and you try your answers.' : rehearsalWords.length ? `Talk it through with Claude, using ${rehearsalWords.length === 1 ? '1 word' : `${rehearsalWords.length} words`}.` : 'Talk it through with Claude.'}
                  disabled={!api || !language}
                  onPress={() => { if (language) openRehearsal(router, repo, cram, notes, language, { now, dayStartsAtHour: H }); }}
                />
              ) : null}
            </Group>
          </>
        ) : null}

        {problem ? <ErrorNote message={problem} /> : null}
        {running ? <Help>{`These words come up for review by ${reviewByDay(cram, now, H)}. After that, they go back to their usual schedule.`}</Help> : null}
        {over ? <Help>{`If you don't finish it, it finishes by itself after ${lastDayToFinish(cram)}. Anything not checked off goes into your next cram.`}</Help> : null}
      </ScrollView>
    </Screen>
  );
}

/** What a finished cram's card says. */
function finishedText(cram: Cram, crams: Cram[]): string {
  const { text, left } = finishedCounts(cram);
  const to = cram.carriedTo ? crams.find((x) => x.id === cram.carriedTo)?.name : undefined;
  const rest = !left ? '' : to ? ` The ${left === 1 ? 'other went' : `other ${left} went`} into ${to}.` : ` Your next cram can take the ${left === 1 ? 'other one' : `other ${left}`}.`;
  return `${text}${rest}`;
}
