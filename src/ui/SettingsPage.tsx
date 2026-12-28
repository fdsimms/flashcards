import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { ANSWER_BUTTON_CHOICES, type AnswerButtons } from '../core/answerButtons';
import { failureText } from '../core/failure';
import { THAI_TEXT_CHOICES, type ThaiTextSize } from '../core/script';
import type { FuriganaMode } from '../core/furigana';
import { LISTENING_PAGE } from '../core/serverCopy';
import { DECK_OPTIONS_LIST, settingsPage, type SettingsPageId } from '../core/settingsPages';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { Group, NavRow, Screen, SECTION_GAP, Section, SwitchRow } from './kit';
import { SheetScroll } from './SheetScroll';
import type { PlanPrefs } from '../tools/plan';
import { loadPlan, subscribePlan } from '../tools/planStorage';
import { testSettingValue } from '../tools/weeklyTest';
import { useWeeklyTests } from '../tools/weeklyTestStorage';
import { AnswerLanguagesRow } from './AnswerLanguages';
import { useMaintaining } from './maintainingPref';
import { useToolPref } from './tools/ToolScreen';
import { answerTimingOn, setAnswerTimingOn } from './useAnswerTiming';
import { StudyScreenRows } from './StudyScreenRows';
import { SettingAnchor, SettingFocus, useSettingFocus } from './settingFocus';
import { reminderTime, useReminderPrefs } from './studyReminder';
import { useStudyToday, useVacationPrefs } from './vacationPrefs';
import { vacationRow } from './vacationNotice';
import { setTiltedCards, useTiltedCards } from './tiltedCards';

/**
 * One page's settings: what the gear in a tab's header opens, and what the page's row in Settings
 * opens. Which settings are on which page is `src/core/settingsPages.ts`; the rows are written out
 * here because each keeps its own state and its own "Couldn't save" alert. A setting that has a screen
 * of its own is a row that opens it.
 */
export function SettingsPage({ page, setting, repo, readerOn, dailySummary, lessonRows, onOpen }: {
  page: SettingsPageId;
  /** The setting Settings' search opened the page for (a `SettingsEntry.id`): the page scrolls to its row. */
  setting?: string;
  repo: Repo & AnkiLink;
  /** Whether Read & Listen is turned on. */
  readerOn: boolean;
  /** What the Daily reading tasks row says (`dailyTasksSummary`), null from a server older than the setting. */
  dailySummary: string | null;
  /** The Lessons page's rows (`LessonSettingsRows`), made by the route: they come from Read & Listen's side of the app, which this file doesn't import. */
  lessonRows: React.ReactNode;
  /** Opens a screen by its route. */
  onOpen: (route: string) => void;
}) {
  const focus = useSettingFocus(setting);
  return (
    <Screen title={settingsPage(page)?.title ?? 'Settings'}>
      <SheetScroll gap={SECTION_GAP} {...focus.scrollProps}>
        <SettingFocus value={focus.found}>
        {page === 'today' ? <TodayRows onOpen={onOpen} /> : null}
        {page === 'decks' ? <DeckRows repo={repo} onOpen={onOpen} /> : null}
        {page === 'read' ? <ReadRows readerOn={readerOn} dailySummary={dailySummary} onOpen={onOpen} /> : null}
        {page === 'lessons' ? lessonRows : null}
        {page === 'practice' ? <PracticeRows /> : null}
        </SettingFocus>
        <Group>
          <NavRow first label="All settings" detail="Every page's settings, and search" onPress={() => onOpen('/settings')} />
        </Group>
      </SheetScroll>
    </Screen>
  );
}

function PracticeRows() {
  const [strokes, setStrokes] = useToolPref('writingStrokes');
  return (
    <Group>
      <SettingAnchor id="strokeOrder" row>
        <SwitchRow first label="Stroke order (Japanese)" hint="Writing by hand shows the order of a character's strokes, downloaded from jsDelivr the first time it comes up." value={strokes} onValueChange={setStrokes} />
      </SettingAnchor>
    </Group>
  );
}

/** Today's plan's saved choices, read again when they change, for its row. */
function usePlanPrefs(): PlanPrefs | undefined {
  const [prefs, setPrefs] = useState<PlanPrefs>();
  useEffect(() => {
    let live = true;
    const read = () => loadPlan().then((p) => { if (live) setPrefs(p.prefs); });
    void read();
    const stop = subscribePlan(read);
    return () => { live = false; stop(); };
  }, []);
  return prefs;
}

function TodayRows({ onOpen }: { onOpen: (route: string) => void }) {
  const plan = usePlanPrefs();
  const tests = useWeeklyTests();
  const reminder = useReminderPrefs();
  const vacation = useVacationPrefs();
  const tilted = useTiltedCards();
  const { today } = useStudyToday();
  const away = vacation ? vacationRow(vacation, today) : undefined;
  return (
    <Group>
      <NavRow first label="Today's plan" value={!plan ? undefined : plan.on ? `${plan.minutes} min` : 'Off'} onPress={() => onOpen('/today-plan')} />
      <NavRow label="Weekly test" value={tests ? testSettingValue(tests.prefs) : undefined} onPress={() => onOpen('/weekly-test-settings')} />
      <NavRow label="Study reminder" value={!reminder ? undefined : reminder.on ? reminderTime(reminder) : 'Off'} onPress={() => onOpen('/reminder')} />
      <NavRow label="Vacation mode" value={away?.value} detail={away?.detail} onPress={() => onOpen('/vacation')} />
      <SettingAnchor id="tiltedCards" row>
        <SwitchRow label="Tilted cards" hint="The cards at the top of Today and the book at the top of Read lie at a slight angle. Off, they lie straight." value={tilted} onValueChange={setTiltedCards} />
      </SettingAnchor>
    </Group>
  );
}

function DeckRows({ repo, onOpen }: { repo: Repo & AnkiLink; onOpen: (route: string) => void }) {
  const [buttons, setButtons] = useState<AnswerButtons>();
  const [hints, setHints] = useState<boolean>();
  const [answerReading, setAnswerReading] = useState<boolean>();
  const [hook, setHook] = useState<boolean>();
  const [answerFirst, setAnswerFirst] = useState<boolean>();
  const [listenByItself, setListenByItself] = useState<boolean>();
  const [senseCount, setSenseCount] = useState<boolean>();
  const [genderCue, setGenderCue] = useState<boolean>();
  const [thaiSize, setThaiSize] = useState<ThaiTextSize>();
  const [timing, setTiming] = useState(answerTimingOn);
  const [furigana, setFurigana] = useState<FuriganaMode>();
  const maintaining = useMaintaining();
  // The budget's total, or null while it's off; undefined until read.
  const [budget, setBudget] = useState<number | null>();
  // Read each time the page shows: they're changed on screens over this one.
  useFocusEffect(useCallback(() => {
    repo.ankiTimeBudget().then((b) => setBudget(b ? b.minutes : null), () => undefined);
    repo.answerButtons().then(setButtons).catch(() => undefined);
    repo.thaiTextSize().then(setThaiSize).catch(() => undefined);
    repo.furiganaMode().then(setFurigana).catch(() => undefined);
  }, [repo]));
  useEffect(() => {
    // One that can't be read shows as it is before anyone changes it, so its switch still works.
    const read = (from: Promise<boolean>, show: (on: boolean) => void, otherwise: boolean) => { from.then(show, () => show(otherwise)); };
    read(repo.showCardHints(), setHints, false);
    read(repo.showAnswerReading(), setAnswerReading, true);
    read(repo.askOwnHook(), setHook, true);
    read(repo.answerFirst(), setAnswerFirst, true);
    read(repo.listenByItself(), setListenByItself, false);
    read(repo.showSenseCount(), setSenseCount, true);
    read(repo.showGenderCue(), setGenderCue, false);
  }, [repo]);

  // Saved first, then shown, so the screen never shows a setting that isn't stored.
  const save = async (write: () => Promise<void>, show: () => void) => {
    try {
      await write();
      show();
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };
  return (
    <>
      <Group>
        <NavRow first label="Answer buttons" value={ANSWER_BUTTON_CHOICES.find((x) => x.value === buttons)?.count} onPress={() => onOpen('/answer-buttons')} />
        {/* Swipe to answer and the tap areas, for every card, so they sit with the answer buttons rather than the Omnilanguage section. */}
        <NavRow label="Taps and swipes" onPress={() => onOpen('/gestures')} />
      </Group>
      <Section title="Omnilanguage cards">
        <Group>
          <SettingAnchor id="answerFirst" row>
            <SwitchRow
              first
              label="Answer before you see it"
              hint="On a card that shows the English, say the word or type it. Show answer still skips it."
              value={answerFirst}
              onValueChange={(on) => save(() => repo.saveAnswerFirst(on), () => setAnswerFirst(on))}
            />
          </SettingAnchor>
          {/* These only change those cards, so they go with the switch above. */}
          {answerFirst !== false ? <AnswerLanguagesRow onOpen={onOpen} /> : null}
          {answerFirst !== false ? (
            <SettingAnchor id="listenByItself" row>
              <SwitchRow
                label="Start listening by itself"
                hint="On those cards, when Answer by speaking is on. It stops when you pause."
                value={listenByItself}
                onValueChange={(on) => save(() => repo.saveListenByItself(on), () => setListenByItself(on))}
              />
            </SettingAnchor>
          ) : null}
          <SettingAnchor id="hints" row>
            <SwitchRow
              label="Show romanization and translation"
              hint="On the answer, without a tap. Romanization on skill cards and Practice too."
              value={hints}
              onValueChange={(on) => save(() => repo.saveShowCardHints(on), () => setHints(on))}
            />
          </SettingAnchor>
          <SettingAnchor id="answerReading" row>
            <SwitchRow
              label="Show reading and pronunciation"
              hint="On the answer, without a tap. Example translations stay behind a tap."
              value={answerReading}
              onValueChange={(on) => save(() => repo.saveShowAnswerReading(on), () => setAnswerReading(on))}
            />
          </SettingAnchor>
          <SettingAnchor id="hook" row>
            <SwitchRow
              label="Ask for your own mnemonic"
              hint="The first time you see a new word. It's shown on the back after that."
              value={hook}
              onValueChange={(on) => save(() => repo.saveAskOwnHook(on), () => setHook(on))}
            />
          </SettingAnchor>
          <SettingAnchor id="senseCount" row>
            <SwitchRow
              label="Show number of meanings and readings"
              hint="On the front, e.g. 2 meanings, or 2 readings for a Japanese word."
              value={senseCount}
              onValueChange={(on) => save(() => repo.saveShowSenseCount(on), () => setSenseCount(on))}
            />
          </SettingAnchor>
          <SettingAnchor id="genderCue" row>
            <SwitchRow
              label="Show a noun's gender on the English side"
              hint="The English is underlined in the gender's color. It gives away part of the answer."
              value={genderCue}
              onValueChange={(on) => save(() => repo.saveShowGenderCue(on), () => setGenderCue(on))}
            />
          </SettingAnchor>
          <NavRow label="Thai text size" value={THAI_TEXT_CHOICES.find((x) => x.value === thaiSize)?.label} onPress={() => onOpen('/thai-text-size')} />
          <NavRow label="Furigana" value={furigana === 'off' ? 'Off' : furigana === 'all' ? 'Every kanji' : furigana ? 'Not learned' : undefined} onPress={() => onOpen('/furigana')} />
        </Group>
      </Section>
      <Section title="Study screen">
        <StudyScreenRows onOpen={onOpen} />
      </Section>
      <Group>
        <NavRow first label="Languages" value={maintaining === undefined ? undefined : maintaining.size ? `${maintaining.size} maintaining` : 'All learning'} onPress={() => onOpen('/languages')} />
        <NavRow label="Scheduling" onPress={() => onOpen('/scheduling')} />
        <NavRow label="Daily time budget" value={budget === undefined ? undefined : budget === null ? 'Off' : `${budget} min`} onPress={() => onOpen('/time-budget')} />
        <NavRow label="Note types" onPress={() => onOpen('/note-types')} />
        <NavRow label="Deck options" onPress={() => onOpen(DECK_OPTIONS_LIST)} />
      </Group>
      <Section title="Collection upkeep">
        <Group>
          <NavRow first label="Check database" onPress={() => onOpen('/check-database')} />
          <NavRow label="Check media" onPress={() => onOpen('/check-media')} />
          <NavRow label="Empty cards" onPress={() => onOpen('/empty-cards')} />
        </Group>
      </Section>
      {/* Under the card in Review: showing the answer, the next card appearing and saving, and before the first answer how long the deck took to open (busyMonitor.ts). */}
      <Section title="Diagnostics">
        <Group>
          <SettingAnchor id="answerTiming" row>
            <SwitchRow first label="Show answer timing" hint="Times each answer under the card, until Franki closes." value={timing} onValueChange={(on) => { setAnswerTimingOn(on); setTiming(on); }} />
          </SettingAnchor>
        </Group>
      </Section>
    </>
  );
}

function ReadRows({ readerOn, dailySummary, onOpen }: { readerOn: boolean; dailySummary: string | null; onOpen: (route: string) => void }) {
  return (
    <Group>
      <NavRow first label="Server" value={readerOn ? 'On' : 'Off'} onPress={() => onOpen('/read-settings')} />
      {readerOn ? (
        <>
          <NavRow label={LISTENING_PAGE} onPress={() => onOpen('/read-listening')} />
          <NavRow label="Daily reading tasks" detail={dailySummary ?? undefined} onPress={() => onOpen('/read-daily-tasks')} />
          <NavRow label="Language settings" onPress={() => onOpen('/read-language')} />
        </>
      ) : null}
    </Group>
  );
}
