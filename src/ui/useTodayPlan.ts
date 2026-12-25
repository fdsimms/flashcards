import { newLessons } from '../tools/grammarCards';
import { unitMet, wordsUnit } from '../tools/courses';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { studyDayStart } from '../core/day';
import { OPEN_AGAIN_MS } from '../core/tapGuard';
import { activeFocus, focusDrill, studyWeekStart, weekKey } from '../core/week';
import { listenMinutes } from '../core/listenWords';
import { ApiError, type Language, type Shelf } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { rehearsalParams } from '../reader/situations';
import { isWatched, minutesFor, textMinutes } from '../reader/shelf';
import { listenOnLessons } from '../reader/storage';
import { cramLanguageOf, cramStepText, dayName, isAskingHowItWent, isRunning, type Cram } from '../core/cram';
import { drillsFor, isDone, type ExtraKind, type ExtraState } from '../tools/extras';
import { loadExtras, subscribeExtras } from '../tools/extrasStorage';
import { countNounsKnown } from '../tools/skills';
import { lessonRow, planUnit, unitLesson } from '../tools/courseCard';
import { checkRecord, missedPart } from '../tools/unitCheck';
import { useUnitChecks } from '../tools/unitCheckStorage';
import {
  FOCUS_REF, TALK_REF, UNIT_READ_WORDS, dayNumberOf, markDone, newWordsDone, parseCheckRef, parseUnitRef, outcomeOf, pickLanguage, planDay, plannedMinutes, recordDay, talkItem, weekDots, withDone, type PlanItem, type PlanKind, type PlanOffer, type PlanPrefs, type PlanState, type SavedPlan,
} from '../tools/plan';
import { carryOver } from '../tools/planSwap';
import { nextToDo } from '../tools/todayCard';
import { loadPlan, recordPlanItem, savePlanPrefs, subscribePlan, updatePlanState } from '../tools/planStorage';
import { loadToolMarks, saveToolPrefs, toolMarks } from '../tools/storage';
import { COUNTING, toolById } from '../tools/tools';
import { openPlanVideo } from './reader/followedPlaylists';
import type { ReaderSource } from './reader/Reader';
import { useApp } from './AppContext';
import type { SwapSource } from './planSwapSource';
import { cramStepNow } from './cram/cramStepNow';
import { useCramIntroduced } from './cram/useCramIntroduced';
import { useQuiet } from './quietPrefs';
import { useCoursesIn } from './useCourses';
import { useCollection, useCrams } from './useCrams';
import { useEarText } from './useEarText';
import { useMaintaining } from './maintainingPref';
import { useMaintainedText } from './useMaintainedText';
import { useListenWords } from './useListenWords';
import { useReadWithWords } from './useReadWithWords';
import { useStudyDay } from './useStudyDay';
import { useStudyPace } from './useStudyPace';
import { useUnitLessons } from './useUnitLessons';
import { useWeekState } from './weekStorage';
import { markDeckTap } from './useAnswerTiming';
import { useWeeklyTestsDue } from './useWeeklyTestsDue';
import { lockedText } from '../tools/weeklyTest';
import { useTalkToday } from './tools/useTalkToday';

/** What the planner picks from (`PlanOffer`) that isn't the deck's, nor asked for only when a plan is made. */
type OtherOffer = Omit<PlanOffer, 'due' | 'fresh' | 'secondsPerReview' | 'secondsPerNew' | 'lessons' | 'ear'>;

/** How long after one tap on an item another one is taken as the same tap. */
const OPEN_GAP_MS = OPEN_AGAIN_MS;

/**
 * Today's plan (src/tools/plan.ts) for the Today tab and the end of a review: the language to plan in,
 * what's on offer in it (its deck's reviews and new words, a running cram, the shelf's texts and its
 * videos and podcasts, an easy text to listen to, a Your words lesson, the drill missed most, a scene, an entry, the grammar points
 * due), the day's items kept once made so the list holds still, and which are done, from what Franki
 * records. Needs Read & Listen's deck settings to know which deck is which language, so it plans
 * nothing while those aren't there. Only in a language being learned; a maintained one's easy text comes beside it
 * (`useMaintainedText`). What a part of it can be swapped for is worked out from the same offer (`swapFrom`).
 * Never touches a card.
 */
export function useTodayPlan() {
  const router = useRouter();
  const { decks, reader, repo } = useApp();
  const [plan, setPlan] = useState<{ prefs: PlanPrefs; state: PlanState }>();
  const [extraState, setExtraState] = useState<ExtraState>();
  const [marksIn, setMarksIn] = useState(false);

  useEffect(() => {
    let live = true;
    const read = () => loadPlan().then((p) => { if (live) setPlan({ ...p }); });
    const readExtras = () => loadExtras().then((e) => { if (live) setExtraState(e); });
    read();
    readExtras();
    loadToolMarks().then(() => { if (live) setMarksIn(true); }, () => { if (live) setMarksIn(true); });
    const stop = subscribePlan(read);
    const stopExtras = subscribeExtras(readExtras);
    return () => { live = false; stop(); stopExtras(); };
  }, []);

  const hour = reader.dayStartsAtHour;
  const day = useStudyDay(hour);
  const readerDecks = reader.settings?.decks;
  // Only the languages being learned (src/core/maintaining.ts), so none is planned in until that's been read.
  const maintaining = useMaintaining();
  const languages = useMemo(() => {
    if (!readerDecks || !maintaining) return [];
    return (Object.entries(readerDecks) as [Language, string][]).flatMap(([language, deck]) => {
      if (maintaining.has(language)) return [];
      const row = decks.find((d) => d.deck === deck);
      return row && row.total > 0 ? [{ language, deck, due: row.due, fresh: row.fresh, fromCourse: row.fromCourse ?? 0 }] : [];
    });
  }, [readerDecks, decks, maintaining]);
  const planned = plan?.state.saved?.day === day ? plan.state.saved.language : null;
  const language = plan ? pickLanguage(plan.prefs, languages, planned) : null;
  const deck = languages.find((l) => l.language === language);

  // The week's focus in the language, chosen on the weekly review (src/core/week.ts), and the drill it opens.
  const weekState = useWeekState();
  const thisWeek = useMemo(() => weekKey(studyWeekStart(new Date(), hour)), [day, hour]); // eslint-disable-line react-hooks/exhaustive-deps -- a new study day may start a new week
  const focus = language && weekState ? activeFocus(weekState.focuses, language, thisWeek) : null;
  const focusTarget = focus && language ? focusDrill(focus.key, language, deck?.deck) : null;

  // The shelf in the day's language, for a text to read and a video or episode to watch.
  const api = reader.api;
  const [shelf, setShelf] = useState<{ language: Language; day: string; shelf: Shelf | null }>();
  useEffect(() => {
    if (!api || !language || (shelf?.language === language && shelf.day === day)) return;
    let live = true;
    api.shelf(language).then(
      (got) => { if (live) setShelf({ language, day, shelf: got }); },
      () => { if (live) setShelf({ language, day, shelf: null }); },
    );
    return () => { live = false; };
  }, [api, language, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const shelfIn = !api || (shelf?.language === language && shelf.day === day);

  const { words } = useListenWords(deck?.deck, 30);

  // A cram in the day's language, running or waiting to be finished, the soonest first: its step is an item,
  // worked out the way its page and its card work it out (`cramNextStep`).
  const collection = useCollection(repo);
  const { crams } = useCrams(repo);
  const now = new Date();
  const cram = useMemo<Cram | undefined>(() => {
    if (!language || !collection.loaded) return undefined;
    return crams
      .filter((c) => (isRunning(c, new Date(), hour) || isAskingHowItWent(c, new Date(), hour)) && cramLanguageOf(c, collection.notes) === language)
      .sort((a, b) => a.date.localeCompare(b.date))[0];
  }, [crams, collection.loaded, collection.notes, language, hour, day]); // eslint-disable-line react-hooks/exhaustive-deps -- a new study day can end one
  const introduced = useCramIntroduced(repo, collection.cards, now, hour);
  const cramNow = useMemo(
    () => (cram ? cramStepNow(cram, collection.notes, collection.cards, introduced, api, { now: new Date(), dayStartsAtHour: hour }) : undefined),
    [cram, collection.notes, collection.cards, introduced, api, hour, day], // eslint-disable-line react-hooks/exhaustive-deps -- worked out again each study day
  );
  const cramStep = cramNow?.step;
  const cramWords = cramNow?.words ?? [];


  // The drills in the language, the one missed most first (`drillsFor`): Counting things only once the deck
  // knows a counter (its own screen's test), and nothing that needs sound in Quiet mode.
  const quiet = useQuiet().active;
  const noCounters = useMemo(() => {
    if (!language || !COUNTING[language]?.counterWord || !collection.loaded) return false;
    return !countNounsKnown(language, collection.notes, collection.cards)?.length;
  }, [language, collection.loaded, collection.notes, collection.cards]);
  const drills = useMemo(
    () => (language && marksIn ? drillsFor({ language, marks: toolMarks(), noCounters, quiet, now: new Date(), dayStartsAtHour: hour }) : [])
      .flatMap(({ tool, missed }) => { const title = toolById(tool)?.title; return title ? [{ tool, title, missed }] : []; }),
    [language, marksIn, noCounters, quiet, hour, day], // eslint-disable-line react-hooks/exhaustive-deps -- worked out again each study day
  );

  // The language's course, if it has one (src/tools/courses.ts).
  const courses = useCoursesIn(collection);
  const progress = useMemo(() => courses?.find((p) => p.language === language), [courses, language]);

  // The unit the language's course takes its new words from, for the new words item (`PlanOffer.course`).
  const course = useMemo(() => {
    const unit = progress && wordsUnit(progress);
    return progress && unit && deck ? { unit: progress.units.indexOf(unit) + 1, words: deck.fromCourse } : undefined;
  }, [progress, deck]);

  // The language's weekly test this week (src/tools/weeklyTest.ts), which takes the day's drill, Speak or Write's place until it's taken.
  const weekly = useWeeklyTestsDue(courses);
  const test = weekly?.tests.find((t) => t.language === language);

  // A part of a unit check missed in the language, which comes back as the day's drill (`PlanOffer.check`).
  const checks = useUnitChecks();
  const check = useMemo(() => {
    const missed = progress && missedPart([progress], checks);
    return progress && missed ? { unit: missed.unit + 1, unitId: progress.units[missed.unit].unit.id, part: missed.part } : undefined;
  }, [progress, checks]);

  // The course unit the day's Listen, Read and Speak come from (`PlanOffer.unit`): the one today's plan was made with, so
  // its items still open it once its lesson is heard, else the first with a lesson to hear or the one under way (`planUnit`).
  const saved = plan?.state.saved;
  const savedUnit = saved?.day === day && saved.language === language ? saved.items.map((i) => parseUnitRef(i.ref)).find(Boolean) : undefined;
  const unitAt = progress ? progress.units.findIndex((u) => u.unit.id === savedUnit) : -1;
  const unitLessons = useUnitLessons(api, language, (lessons) => (!progress ? undefined : unitAt >= 0 ? progress.units[unitAt] : planUnit(progress, lessons)));
  const unit = unitLessons.unit;
  const unitIndex = progress && unit ? progress.units.indexOf(unit) : undefined;
  const lesson = unit && unitLessons.lessons ? unitLesson(unit, unitLessons.lessons) : undefined;
  const unitWords = useMemo(() => unit?.words.filter((w) => w.started) ?? [], [unit]);

  // The day's plan is kept once made, and made again for a new day, language or length, or when the focus, the cram or the test changes.
  const focusKey = focus && focusTarget ? focus.key : undefined;
  const testKey = test?.week;
  const keep = !!saved && saved.day === day && saved.language === language && saved.minutes === plan?.prefs.minutes && saved.focus === focusKey && saved.cram === cram?.id && saved.test === testKey;
  // How long the learner's reviews and new words take in the deck, read only when a plan is to be made.
  const pace = useStudyPace(repo, deck?.deck, collection, { day, dayStartsAtHour: hour, wanted: !keep });
  // The easy text to listen to, asked for only when a plan is to be made, since asking can have one written.
  const ear = useEarText(api, language, day, !!plan?.prefs.on && plan.prefs.kinds.ear && !keep && !quiet);

  // The One-minute talk (src/reader/talk.ts), a turn of Speak, ahead of the others while its topic is under way. Never in Quiet mode, like Review's microphone.
  const talk = useTalkToday(api && !quiet ? language : null, day);

  // What's on offer besides the deck's own reviews and new words. Known with a plan kept too, since what part of it can be swapped for comes from it.
  const others = useMemo<OtherOffer | null>(() => {
    if (!language || !shelfIn || talk === undefined || words === null || !marksIn || !collection.loaded || !weekly || (progress && !unitLessons.asked)) return null;
    const s = shelf?.shelf;
    // The text nearest a comfortable read (95% known), and the video or episode waiting longest.
    const read = s?.texts.slice().sort((a, b) => Math.abs(a.coverage - 0.95) - Math.abs(b.coverage - 0.95))[0];
    const watch = s?.own?.find(isWatched);
    return {
      ...(read ? { read: { id: read.id, title: read.title, minutes: minutesFor(read.lines), coverage: read.coverage } } : {}),
      ...(watch ? { watch: { id: watch.id, title: watch.title, minutes: textMinutes(watch), what: watch.podcast ? 'podcast' as const : 'video' as const } } : {}),
      ...(api && words.length >= 3 ? { listen: { words: words.length, minutes: listenMinutes(words) } } : {}),
      ...(drills[0] ? { drill: drills[0] } : {}),
      speak: !!api,
      write: !!api,
      ...(talk ? { talk } : {}),
      ...(focus && focusTarget ? { focus: { label: focus.label } } : {}),
      ...(check ? { check } : {}),
      ...(test && test.state !== 'taken' ? { test: { questions: test.questions, minutes: test.minutes } } : {}),
      ...(cram ? { cram: { id: cram.id, name: cram.name } } : {}),
      ...(course ? { course } : {}),
      ...(api && unit && unitIndex !== undefined ? {
        unit: { number: unitIndex + 1, id: unit.unit.id, scene: unit.unit.scene, open: unitMet(unit), lesson: !lesson?.heard, read: unitWords.length >= UNIT_READ_WORDS },
      } : {}),
    };
  }, [language, shelfIn, shelf, words, talk, marksIn, collection.loaded, weekly, test, drills, api, focus, focusTarget, check, cram, course, progress, unit, unitIndex, unitLessons.asked, lesson?.heard, unitWords]);
  const offer = useMemo<PlanOffer | null>(() => (!others || !deck || ear === undefined || pace === undefined ? null : {
    ...others,
    due: deck.due,
    fresh: deck.fresh,
    secondsPerReview: pace.review,
    secondsPerNew: pace.new,
    lessons: newLessons(collection.notes, collection.cards, deck.deck),
    ...(ear ? { ear: { id: ear.id, title: ear.title, minutes: minutesFor(ear.lines) } } : {}),
  }), [others, deck, ear, pace, collection.notes, collection.cards]);

  // The day's plan as it's made, before what was swapped or skipped in the one before it today is carried over.
  const made = useMemo<SavedPlan | null>(() => {
    if (!plan?.prefs.on || !language || keep || !offer) return null;
    return { day, language, minutes: plan.prefs.minutes, ...(focusKey ? { focus: focusKey } : {}), ...(cram ? { cram: cram.id } : {}), ...(testKey ? { test: testKey } : {}), items: planDay(plan.prefs, offer, dayNumberOf(day)) };
  }, [plan, language, keep, offer, day, focusKey, cram?.id, testKey]); // eslint-disable-line react-hooks/exhaustive-deps -- the cram only by its id
  // The day's items: kept once made, so the list holds still as things are done (reviews done
  // would otherwise drop out).
  const items = useMemo<PlanItem[] | null>(() => {
    if (!plan?.prefs.on || !language) return null;
    if (keep && saved) return saved.items;
    return made && carryOver(saved, made);
  }, [plan, language, keep, saved, made]);
  useEffect(() => {
    if (made) void updatePlanState((s) => ({ ...s, saved: { ...made, items: carryOver(s.saved, made) } }));
  }, [made]);

  const start = studyDayStart(new Date(), hour).getTime();
  const done = useCallback((item: PlanItem): boolean => {
    if (!language || !deck) return false;
    // For one swapped in, only what's been done since: another text read this morning isn't this one.
    const since = Math.max(start, item.chosen ?? 0);
    const recorded = () => (plan?.state.done[`${item.kind}|${language}`] ?? 0) >= since;
    switch (item.kind) {
      case 'reviews': return deck.due === 0;
      case 'new': return newWordsDone(item, deck.fresh);
      case 'read':
      case 'watch': return (extraState?.reads[language] ?? 0) >= since;
      case 'drill':
        // The week's focus counts as done once its drill is opened today: its drills keep no count of their own here.
        if (item.ref === FOCUS_REF) return (plan?.state.done[`focus|${language}`] ?? 0) >= since;
        // A missed part of a unit check is done once it's been taken again today, passed or not.
        if (parseCheckRef(item.ref)) {
          const { unitId, part } = parseCheckRef(item.ref)!;
          return (checkRecord(checks, language, unitId)?.parts[part]?.at ?? 0) >= since;
        }
        return !!extraState && !!item.ref && isDone(extraState, { kind: item.ref as ExtraKind, language }, since);
      // Done when the cram says today's step is (or it's been finished); a cram since gone is done too.
      case 'cram': return !cram || cram.id !== item.ref || cramStep?.kind === 'done' || !!cram.finishedAt;
      case 'test': return test?.state === 'taken';
      // The talk keeps its own days; a scene doesn't stand in for it.
      case 'speak': return item.ref === TALK_REF ? !!talk?.done : recorded();
      default: return recorded();
    }
  }, [language, deck, extraState, plan, start, cram, cramStep?.kind, checks, test?.state, talk?.done]);

  // A cram's step changes as it's done, so its detail is written as shown.
  const cramDetail = cram && cramStep && language
    ? `${cramStepText(cramStep, cram, cramWords.map((n) => n.id), LANGUAGES[language].name, { now, dayStartsAtHour: hour }).headline}\n${dayName(cram, now, hour)}`
    : undefined;
  const shown = useMemo(() => {
    if (!items) return null;
    const byKind = new Map(items.map((i) => [i.kind, i] as const));
    const marked = withDone(items, (k: PlanKind) => done(byKind.get(k)!));
    return {
      ...marked,
      items: marked.items.map((i) => (i.kind === 'cram' && cramDetail ? { ...i, detail: cramDetail }
        // A unit's audio lesson says where it's got to, as its row on the course card does.
        : i.kind === 'listen' && unit && parseUnitRef(i.ref) === unit.unit.id ? { ...i, detail: lessonRow(unit, unitLessons.lessons).detail }
        // Another topic can have been picked since the plan was made.
        : i.kind === 'speak' && i.ref === TALK_REF && talk ? { ...i, ...talkItem(talk) }
        // The weekly test waits for the day's reviews in the language.
        : i.kind === 'test' && !i.done && test?.state === 'locked' ? { ...i, detail: lockedText(LANGUAGES[test.language].name) }
        : i)),
    };
  }, [items, done, cramDetail, unit, unitLessons.lessons, test, talk]);

  // The easy text of a language being maintained, when its turn comes: beside the plan, or on its own with no language being learned.
  const easy = useMaintainedText(api, plan, day, hour, quiet);
  const all = useMemo(() => {
    if (!easy?.language) return shown;
    const heard = (plan?.state.done[`ear|${easy.language}`] ?? 0) >= start;
    return { items: [...(shown?.items ?? []), markDone(easy, heard)], doneMinutes: (shown?.doneMinutes ?? 0) + (heard ? easy.minutes : 0) };
  }, [shown, easy, plan, start]);

  // The day's outcome for the week's dots.
  const outcome = all ? outcomeOf(all.items) : null;
  useEffect(() => {
    if (!all || !plan) return;
    if ((plan.state.days[day] ?? null) === outcome) return;
    updatePlanState((s) => recordDay(s, day, outcome));
  }, [outcome, day]); // eslint-disable-line react-hooks/exhaustive-deps

  // A unit's text waits on a sync and the server: once this screen is out of sight, the reader doesn't open (useReadWithWords).
  const readWithWords = useReadWithWords();
  const here = useRef(false);
  useFocusEffect(useCallback(() => { here.current = true; return () => { here.current = false; }; }, []));

  const openedAt = useRef(0);
  const open = useCallback(async (item: PlanItem): Promise<string | undefined> => {
    if (Date.now() - openedAt.current < OPEN_GAP_MS) return undefined;
    // An easy text opens in its own language, which for a maintained one isn't the plan's.
    if (item.kind === 'ear') {
      if (!api) return 'Turn on Read & Listen in Settings to listen to a text.';
      openedAt.current = Date.now();
      router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'shelf', textId: Number(item.ref), order: [] } satisfies ReaderSource) } });
      return undefined;
    }
    if (!language || !deck) return undefined;
    openedAt.current = Date.now();
    if (item.video) {
      if (!api) return 'Turn on Read & Listen in Settings to watch a video.';
      await openPlanVideo(item.video, language, (params) => { if (here.current) router.push({ pathname: '/watch', params }); });
      return undefined;
    }
    // An item from a course unit opens the unit's own text, lesson or scene, with its words being studied.
    const fromUnit = unit && parseUnitRef(item.ref) === unit.unit.id ? unit : undefined;
    if (fromUnit && item.kind === 'read') {
      if (!api) return 'Turn on Read & Listen in Settings to read a text.';
      void readWithWords(language, unitWords.map((w) => w.word), () => here.current, { name: fromUnit.unit.scene });
      return undefined;
    }
    if (fromUnit && item.kind === 'listen') {
      if (!api) return 'Turn on Read & Listen in Settings to make a lesson.';
      if (!unitLessons.lessons) {
        openedAt.current = 0;
        return "Couldn't reach Read & Listen. Try again.";
      }
      if (lesson?.state === 'ready') router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(lesson) } });
      // Not made yet, or it failed: ask for it, and the item says when it's ready. Nothing to do while it's being made.
      else if (lesson?.state !== 'making' && !unitLessons.making) unitLessons.make();
      return undefined;
    }
    if (fromUnit && item.kind === 'speak') {
      if (!api) return 'Turn on Read & Listen in Settings to practice speaking.';
      saveToolPrefs({ language });
      router.push({ pathname: '/tool', params: { ...rehearsalParams(language, fromUnit.unit.scene, unitWords.map((w) => ({ text: w.word, english: w.meaning }))), partner: 'scene' } });
      return undefined;
    }
    switch (item.kind) {
      case 'reviews':
      case 'new':
        markDeckTap();
        router.push({ pathname: '/review', params: { deck: deck.deck } });
        return undefined;
      case 'read':
        if (!api) return 'Turn on Read & Listen in Settings to read a text.';
        // Read goes to the plan's language, so the text's Next is from its shelf too.
        try {
          reader.setSettings(await api.updateSettings({ language }));
        } catch (e) {
          openedAt.current = 0; // nothing opened: Try again is taken at once
          return e instanceof ApiError ? e.message : "Couldn't open Read & Listen. Try again.";
        }
        // An item kept from before it said which text it was opens the shelf the text is on.
        if (item.ref && !parseUnitRef(item.ref)) router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'shelf', textId: Number(item.ref), order: [Number(item.ref)] } satisfies ReaderSource) } });
        else router.navigate('/read');
        return undefined;
      case 'cram':
        router.push({ pathname: '/cram', params: { id: item.ref ?? '' } });
        return undefined;
      case 'watch':
        router.push({ pathname: '/watch', params: { text: item.ref ?? '' } });
        return undefined;
      case 'drill':
        if (parseCheckRef(item.ref)) {
          const { unitId, part } = parseCheckRef(item.ref)!;
          router.push({ pathname: '/unit-check', params: { language, unit: unitId, part } });
          return undefined;
        }
        if (item.ref === FOCUS_REF) {
          if (!focusTarget) return "This week's focus has no drill to open.";
          saveToolPrefs({ language });
          recordPlanItem('focus', language);
          router.push(focusTarget);
          return undefined;
        }
        saveToolPrefs({ language });
        router.push({ pathname: '/tool', params: { id: item.ref ?? 'counting' } });
        return undefined;
      case 'speak':
      case 'write':
        saveToolPrefs({ language });
        router.push({ pathname: '/tool', params: { id: item.kind === 'write' ? 'journal' : item.ref === TALK_REF ? 'talk' : 'situations' } });
        return undefined;
      case 'test':
        if (!test) return 'The weekly test is off in this language. Turn it on in Settings, Weekly test.';
        if (test.state === 'locked') return `Finish today's ${LANGUAGES[language].name} reviews first. The test opens once they're done.`;
        router.push({ pathname: '/weekly-test', params: { language } });
        return undefined;
      case 'listen':
        if (!api) return 'Turn on Read & Listen in Settings to make a lesson.';
        try {
          reader.setSettings(await api.updateSettings({ language }));
        } catch (e) {
          openedAt.current = 0;
          return e instanceof ApiError ? e.message : "Couldn't open Listen. Try again.";
        }
        listenOnLessons();
        router.navigate('/lessons');
        return undefined;
    }
  }, [language, deck, router, api, reader.setSettings, focusTarget, unit, unitWords, unitLessons, lesson, readWithWords, test]);

  // What a part of the plan can be swapped for, for the swap sheet (planSwapSource.ts). The One-minute talk is given once a day, and the test once a week.
  const swapFrom = useMemo<SwapSource | null>(() => {
    if (!language || !all) return null;
    const { talk: _talk, ...rest } = others ?? {};
    return {
      day, language, items: all.items,
      offer: others && { ...rest, ...(talk && !talk.done ? { talk } : {}), drills },
      ear: !!plan?.prefs.kinds.ear && !quiet,
    };
  }, [day, language, all, others, talk, drills, plan?.prefs.kinds.ear, quiet]);

  const testLocked = test?.state === 'locked';
  const savePrefs = useCallback((next: PlanPrefs) => savePlanPrefs(next), []);

  return {
    /** Known once the plan's settings are read and, with Read & Listen on, its settings and the shelf too. */
    ready: !!plan && !!maintaining && (!api || !!reader.settings) && (!language || items !== null || !plan.prefs.on),
    on: !!plan?.prefs.on && !!all,
    prefs: plan?.prefs,
    savePrefs,
    language,
    languageName: language ? LANGUAGES[language].name : '',
    /** The week's focus in the plan's language, when it has a drill (the weekly review's choice). */
    focus: focusKey ? focus?.label : undefined,
    languages: languages.map((l) => l.language),
    items: all?.items ?? [],
    minutes: plan?.prefs.minutes ?? 0,
    doneMinutes: all?.doneMinutes ?? 0,
    planned: plannedMinutes(all?.items ?? []),
    week: plan ? weekDots(plan.state, day) : [],
    open,
    day,
    swapFrom,
    /** The cram whose step is an item, so Today doesn't show it a card of its own as well. */
    cramId: items?.some((i) => i.kind === 'cram') ? cram?.id : undefined,
    /** The language whose weekly test is an item, so the Weekly tests card doesn't show it as well. */
    testLanguage: items?.some((i) => i.kind === 'test') ? language ?? undefined : undefined,
    /** The first item not done yet past reviews and new words, for the end of a review. */
    next: nextToDo(all?.items.filter((i) => i.kind !== 'reviews' && i.kind !== 'new') ?? [], testLocked),
    /** Whether the weekly test is still waiting for the day's reviews, so it can't be started. */
    testLocked,
  };
}
