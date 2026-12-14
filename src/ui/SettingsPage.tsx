import { useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { ANSWER_BUTTON_CHOICES, type AnswerButtons } from '../core/answerButtons';
import { failureText } from '../core/failure';
import { THAI_TEXT_CHOICES, type ThaiTextSize } from '../core/script';
import type { FuriganaMode } from '../core/furigana';
import { DECK_OPTIONS_LIST, settingsPage, type SettingsPageId } from '../core/settingsPages';
import type { Repo } from '../db/repo';
import { Group, Help, NavRow, Screen, SECTION_GAP, Section, SwitchRow } from './kit';
import type { PlanPrefs } from '../tools/plan';
import { loadPlan, subscribePlan } from '../tools/planStorage';
import { useToolPref } from './tools/ToolScreen';
import { answerTimingOn, setAnswerTimingOn } from './useAnswerTiming';
import { StudyScreenRows } from './StudyScreenRows';
import { SettingAnchor, SettingFocus, useSettingFocus } from './settingFocus';
import { reminderTime, useReminderPrefs } from './studyReminder';
import { useStudyToday, useVacationPrefs } from './vacationPrefs';
import { vacationDetail } from './vacationNotice';
import { space, readable } from './theme';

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
  repo: Repo;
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
      <ScrollView {...focus.scrollProps} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: SECTION_GAP }}>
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
      </ScrollView>
    </Screen>
  );
}

function PracticeRows() {
  const [strokes, setStrokes] = useToolPref('writingStrokes');
  return (
    <Group>
      <SettingAnchor id="strokeOrder" row>
        <SwitchRow first label="Stroke order (Japanese)" hint="Writing by hand shows the order a kana or kanji is written in. Each character's strokes are downloaded from jsDelivr the first time it comes up." value={strokes} onValueChange={setStrokes} />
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
  const reminder = useReminderPrefs();
  const vacation = useVacationPrefs();
  const { today } = useStudyToday();
  return (
    <Group>
      <NavRow
        first
        label="Today's plan"
        loading={!plan}
        detail={!plan ? undefined : plan.on ? `${plan.minutes} minutes a day` : 'Off. A few things for the day at the top of Today'}
        onPress={() => onOpen('/today-plan')}
      />
      <NavRow
        label="Study reminder"
        loading={!reminder}
        detail={!reminder ? undefined : reminder.on ? `Every day at ${reminderTime(reminder)}` : 'Off. A notification each day with how many cards are waiting'}
        onPress={() => onOpen('/reminder')}
      />
      <NavRow label="Vacation mode" loading={!vacation} detail={vacation ? vacationDetail(vacation, today) : undefined} onPress={() => onOpen('/vacation')} />
    </Group>
  );
}

function DeckRows({ repo, onOpen }: { repo: Repo; onOpen: (route: string) => void }) {
  const [buttons, setButtons] = useState<AnswerButtons>();
  const [hints, setHints] = useState<boolean>();
  const [hook, setHook] = useState<boolean>();
  const [senseCount, setSenseCount] = useState<boolean>();
  const [genderCue, setGenderCue] = useState<boolean>();
  const [thaiSize, setThaiSize] = useState<ThaiTextSize>();
  const [timing, setTiming] = useState(answerTimingOn);
  const [furigana, setFurigana] = useState<FuriganaMode>();
  // Read each time the page shows: they're changed on screens over this one.
  useFocusEffect(useCallback(() => {
    repo.answerButtons().then(setButtons).catch(() => undefined);
    repo.thaiTextSize().then(setThaiSize).catch(() => undefined);
    repo.furiganaMode().then(setFurigana).catch(() => undefined);
  }, [repo]));
  useEffect(() => { repo.showCardHints().then(setHints); repo.askOwnHook().then(setHook); repo.showSenseCount().then(setSenseCount); repo.showGenderCue().then(setGenderCue); }, [repo]);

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
        <NavRow first label="Answer buttons" loading={buttons === undefined} detail={ANSWER_BUTTON_CHOICES.find((x) => x.value === buttons)?.label} onPress={() => onOpen('/answer-buttons')} />
        {/* Swipe to answer and the tap areas, for every card, so they sit with the answer buttons rather than the Omnilanguage section. */}
        <NavRow label="Taps and swipes" detail="Swipe to answer, and what a tap or swipe does" onPress={() => onOpen('/gestures')} />
      </Group>
      <Section footer={<Help>These apply to Omnilanguage cards. Other note types use the answer buttons and their own templates.</Help>}>
        <Group>
          <SettingAnchor id="hints" row>
            <SwitchRow
              first
              label="Show romanization and translation"
              hint="Show them on the answer without a tap."
              value={!!hints}
              onValueChange={(on) => save(() => repo.saveShowCardHints(on), () => setHints(on))}
            />
          </SettingAnchor>
          <SettingAnchor id="hook" row>
            <SwitchRow
              label="Ask for your own mnemonic"
              hint="The first time you see a new word, ask for a mnemonic of your own. It's shown on the back after that."
              value={!!hook}
              onValueChange={(on) => save(() => repo.saveAskOwnHook(on), () => setHook(on))}
            />
          </SettingAnchor>
          <SettingAnchor id="senseCount" row>
            <SwitchRow
              label="Show number of meanings and readings"
              hint="On the front of a card, show how many meanings the answer has (e.g. 2 meanings), and how many readings when a Japanese word is read more than one way (e.g. 2 readings)."
              value={!!senseCount}
              onValueChange={(on) => save(() => repo.saveShowSenseCount(on), () => setSenseCount(on))}
            />
          </SettingAnchor>
          <SettingAnchor id="genderCue" row>
            <SwitchRow
              label="Show a noun's gender on the English side"
              hint="On a card that shows the English and asks for the word, underline the English in the noun's gender color. This gives away part of the answer."
              value={!!genderCue}
              onValueChange={(on) => save(() => repo.saveShowGenderCue(on), () => setGenderCue(on))}
            />
          </SettingAnchor>
          <NavRow label="Thai text size" loading={thaiSize === undefined} detail={THAI_TEXT_CHOICES.find((x) => x.value === thaiSize)?.label} onPress={() => onOpen('/thai-text-size')} />
          <NavRow label="Furigana" loading={furigana === undefined} detail={furigana === 'off' ? 'Off' : furigana === 'all' ? 'Every kanji' : furigana ? 'Not learned' : undefined} onPress={() => onOpen('/furigana')} />
        </Group>
      </Section>
      <StudyScreenRows onOpen={onOpen} />
      <Group>
        <NavRow first label="Scheduling" detail="When the next day starts, learn ahead, time limit, daily limits, load balancer" onPress={() => onOpen('/scheduling')} />
        <NavRow label="Daily time budget" detail="Keep several decks to one total of minutes a day" onPress={() => onOpen('/time-budget')} />
        <NavRow label="Note types" detail="How each note type's cards look: templates and styling" onPress={() => onOpen('/note-types')} />
        <NavRow label="Deck options" detail="Skill cards, cards in progress, new cards, fonts and more, for each deck" onPress={() => onOpen(DECK_OPTIONS_LIST)} />
      </Group>
      <Section title="Collection upkeep">
        <Group>
          <NavRow first label="Check Database" detail="Find and fix problems in the Anki collection" onPress={() => onOpen('/check-database')} />
          <NavRow label="Check Media" detail="Images and sounds no note uses, and ones notes use that are missing" onPress={() => onOpen('/check-media')} />
          <NavRow label="Empty Cards" detail="Cards whose front would show nothing" onPress={() => onOpen('/empty-cards')} />
        </Group>
      </Section>
      <Section title="Diagnostics" footer={<Help>Times each answer in Review, on a line under the card: showing the answer, the next card appearing, and saving. Until the first answer, the line also shows how long the deck took to open, and which steps took the time. Stays on until Franki is closed.</Help>}>
        <Group>
          <SettingAnchor id="answerTiming" row>
            <SwitchRow first label="Show answer timing" value={timing} onValueChange={(on) => { setAnswerTimingOn(on); setTiming(on); }} />
          </SettingAnchor>
        </Group>
      </Section>
    </>
  );
}

function ReadRows({ readerOn, dailySummary, onOpen }: { readerOn: boolean; dailySummary: string | null; onOpen: (route: string) => void }) {
  return (
    <Group>
      <NavRow first label="Server" detail={readerOn ? 'On. Turn off, or share counts and crams with dundundun' : 'Off. Texts to read and listen to, written from your decks'} onPress={() => onOpen('/read-settings')} />
      {readerOn ? (
        <>
          <NavRow label="Reading and listening" detail="Voices, highlighting, slow speed, meanings, word forms" onPress={() => onOpen('/read-listening')} />
          <NavRow label="Daily reading tasks" detail={dailySummary ?? 'Which languages get a task each day'} onPress={() => onOpen('/read-daily-tasks')} />
          <NavRow label="Language settings" detail="Grammar, vocabulary and voices for the language you're reading" onPress={() => onOpen('/read-language')} />
        </>
      ) : null}
    </Group>
  );
}
