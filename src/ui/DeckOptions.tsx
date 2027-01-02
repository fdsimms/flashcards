import { useFocusEffect, useRouter, usePreventRemove } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { DEFAULT_GATE_CAP } from '../core/config';
import { failureText } from '../core/failure';
import { groupByDeck, inProgressCount, isInDeck } from '../core/deckTree';
import { hasDrills } from '../core/drillLimit';
import { nativeCandidates } from '../core/nativeRecording';
import { nativeWanted } from '../anki/nativeRecordings';
import { skillCardIds } from '../core/skillTag';
import { GURU_INTERVAL_DAYS, parseGateCap } from '../core/progress';
import { deckHasAspectLanguage } from '../core/aspectCheck';
import { deckHasForms } from '../core/forms';
import { deckPresetOf } from '../core/deckPreset';
import { paramsForDeck } from '../core/scheduler';
import { goalTarget, goalTurnedOff, limitHold, type LimitHold } from '../core/dailyGoal';
import { isListeningCard } from '../core/quietMode';
import type { DeckParams, DeckSettings, Note } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import type { RecordDeps } from '../anki/recordService';
import { deckScripts } from '../core/fontScripts';
import { hasEarCards } from '../tools/earTraining/cards';
import { languageOfDeck } from '../tools/skills';
import type { Script } from '../core/fonts';
import { sentenceVoice } from '../core/recording';
import { useApp } from './AppContext';
import { DeckDailyGoal } from './DeckDailyGoal';
import type { BudgetShare } from './DeckBudgetShare';
import { addToBudget, removeFromBudget, setBudgetLevel, turnBudgetOn } from './useTimeBudget';
import { DEFAULT_BUDGET_LEVEL, DEFAULT_BUDGET_MINUTES, hasGoal, inBudget, type TimeBudget } from '../core/timeBudget';
import { DeckDailyLimits } from './DeckDailyLimits';
import { dropGateUnderGoal, tuneDeck, turnGoalOff } from './dailyGoals';
import { raiseLimit } from './raiseLimit';
import { DeckFontOptions } from './DeckFontOptions';
import { hasCompounds } from '../core/compoundHold';
import { DeckDrillLimit } from './DeckDrillLimit';
import { DeckFormsPractice, DeckLookalikes, DeckWordRows } from './DeckWordOptions';
import { DeckStudyingRows } from './DeckStudyingRows';
import { useMaintainedDecks } from './maintainingPref';
import { DECK_OPTION_PAGES, gateValue, goalValue, type DeckOptionPage } from '../core/deckOptionPages';
import { DeckPriorityOptions } from './DeckPriorityOptions';
import { DeckRecordings } from './DeckRecordings';
import { HoldStrip } from './HoldUndo';
import { Form } from './Ghost';
import { Group, Help, Loading, NavRow, Screen, Section, SwitchRow } from './kit';
import { NumberRow } from './SettingRows';
import { SheetBody, TableSheet } from './TableSheet';
import { space, readable } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';

const NOTHING_SET: DeckSettings = {};

/**
 * Settings made in the app for one deck: the daily goal and the progress gate, Anki options, skill cards,
 * how the deck is studied, its words' settings and recordings. One page of rows that show their values;
 * a setting with more to it opens a page of its own, this screen again with `page` set (`onPage`).
 */
export function DeckOptions({ repo, deck, page, onPage, onCustomStudy, onSkillCards, onEarTraining, onBrowse, onAnkiOptions, onNativeRecordings, recorder }: { repo: Repo & AnkiLink; deck: string; /** One setting's page (deckOptionPages.ts); undefined for the row page. */ page?: DeckOptionPage; onPage: (page: DeckOptionPage) => void; onCustomStudy: () => void; onSkillCards: () => void; onEarTraining: () => void; onBrowse: () => void; onAnkiOptions: () => void; /** Native recordings for the deck's words (DeckNative.tsx). */ onNativeRecordings?: () => void; recorder: RecordDeps | null }) {
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [read, setSettings] = useState<DeckSettings | null>(null);
  // Until it's read, the page is drawn from the defaults with no values shown (`Form`).
  const loading = !read;
  const settings = read ?? NOTHING_SET;
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [capText, setCapText] = useState('');
  const [error, setError] = useState<string>();
  const [inProgress, setInProgress] = useState<number>();
  // An Anki filtered deck has no limits or cards of its own to add to, so custom study isn't offered on it.
  const [filtered, setFiltered] = useState(false);
  // Whether the deck is studied with an Anki preset, which Anki options edits.
  const [hasPreset, setHasPreset] = useState(true);
  // Every deck's settings, for what this deck inherits from the decks above it.
  const [all, setAll] = useState<Map<string, DeckSettings>>(new Map());
  // The scripts this deck's cards are written in, for the card fonts that can draw them (`deckScripts`).
  const [scripts, setScripts] = useState<Script[]>([]);
  // Every note, for Tagged cards first's tag suggestions and counts.
  const [allNotes, setAllNotes] = useState<Note[]>([]);
  // Whether the deck has Russian or Polish notes, the only ones the verb aspect setting does anything for.
  const [aspectApplies, setAspectApplies] = useState(false);
  // Whether any note in the deck lists forms, which Forms practice needs.
  const [formsApply, setFormsApply] = useState(false);
  // Whether the deck has compound words a hold could apply to (`hasCompounds`).
  const [compoundsApply, setCompoundsApply] = useState(false);
  // Whether the deck has reverse or listening cards, which the wait settings are for.
  const [waitApplies, setWaitApplies] = useState(!!languageOfDeck(deck));
  // Whether the deck has listening cards that can play a sentence (`sentenceVoice`) once their word is known well.
  const [listeningApplies, setListeningApplies] = useState(!!languageOfDeck(deck));
  // Whether any word in the deck could get a native recording (`nativeCandidates`), which Native recordings needs.
  const [nativeApplies, setNativeApplies] = useState(false);
  // Every deck's Anki settings, for what a daily goal can set here (`goalTarget`).
  const [params, setParams] = useState<Map<string, DeckParams>>(new Map());
  // The daily time budget, which this deck can share instead of keeping a goal of its own.
  const [budget, setBudget] = useState<TimeBudget>();
  const router = useRouter();
  const { refresh, undo, reader } = useApp();
  // Its language is being maintained, so it takes no new cards whatever is set here (src/core/maintaining.ts).
  const maintaining = useMaintainedDecks()(deck);
  const saving = useRef(Promise.resolve());

  useEffect(() => {
    setLoadError(null);
    (async () => {
      await saving.current; // a reload after a failed save reads what the saves still queued wrote
      const [all, cards, notes, params] = await Promise.all([repo.listDeckSettings(), repo.listCards(deck), repo.listNotes(), repo.listDeckParams()]);
      setFiltered(!!paramsForDeck(deck, params)?.filtered);
      setHasPreset(!!deckPresetOf(deck, params));
      setScripts(deckScripts(deck, notes));
      setAllNotes(notes);
      setAspectApplies(deckHasAspectLanguage(deck, notes));
      setFormsApply(deckHasForms(deck, notes));
      setCompoundsApply(hasCompounds(deck, notes));
      setWaitApplies(cards.some((c) => c.kind === 'reverse' || c.kind === 'audio'));
      const byId = new Map(notes.map((n) => [n.id, n]));
      setListeningApplies(cards.some((c) => isListeningCard(c) && byId.has(c.noteId) && sentenceVoice(byId.get(c.noteId)!)));
      setParams(params);
      setBudget(await repo.ankiTimeBudget().catch(() => undefined));
      const nativeConfig = await repo.ankiNativeRecordings().catch(() => null);
      setNativeApplies(!!nativeConfig && nativeCandidates(notes.filter((n) => isInDeck(n.deck, deck)), (l) => nativeWanted(nativeConfig, l)).candidates.length > 0);
      // A goal and a gate set before they excluded each other: the gate goes (`withoutGateUnderGoal`).
      const s = await dropGateUnderGoal(repo, deck, all.get(deck) ?? {});
      setAll(new Map(all).set(deck, s));
      setSettings(s);
      setCapText(String(s.gateCap ?? DEFAULT_GATE_CAP));
      setInProgress(inProgressCount(deck, groupByDeck(cards, new Map(notes.map((n) => [n.id, n.deck]))), skillCardIds(notes, cards)));
    })().catch((e) => setLoadError(failureText(e, { what: "Couldn't load this deck's options.", next: 'Try again.' })));
  }, [repo, deck, attempt, undo.version]);

  // The row page reads everything again when a setting's page over it closes, so its values follow.
  const shownOnce = useRef(false);
  useFocusEffect(useCallback(() => {
    if (shownOnce.current && !page) setAttempt((n) => n + 1);
    shownOnce.current = true;
  }, [page]));

  // Writes queue behind each other, so a quick toggle-then-edit can't land out of order. A failed
  // write is said and the queue goes on, so later saves (and leaving the screen) aren't stuck behind it;
  // the screen is read back from what's stored, so it doesn't go on showing the setting that wasn't saved.
  const save = (next: DeckSettings) => {
    setSettings(next);
    saving.current = saving.current
      .then(() => repo.saveDeckSettings(deck, next))
      .catch((e) => {
        Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
        setAttempt((n) => n + 1);
      });
  };

  // A daily goal's value worked out again once the saves before it have landed, then the screen
  // and the deck list read back, so the deck's counts show what it set.
  const retune = async () => {
    await saving.current;
    try { await tuneDeck(repo, deck); } finally { setAttempt((n) => n + 1); refresh().catch(() => undefined); }
  };

  // The limit holding the goal back raised to what the goal has time for, with Undo, and the value worked out again.
  const raiseHere = async (hold: LimitHold) => {
    await saving.current;
    try {
      await raiseLimit(repo, deck, hold, (change) => undo.record(change, { strip: true }));
    } finally { setAttempt((n) => n + 1); refresh().catch(() => undefined); }
  };

  // The goal off, and what it replaced put back (in Anki too, for its own deck limit), behind the saves before it.
  const turnGoalOffHere = () => {
    if (loading) return;
    setSettings(goalTurnedOff(settings, goalTarget(deck, settings, params)).settings);
    saving.current = saving.current
      // A deck in the daily time budget leaves it, so the decks left are tuned again too.
      .then(() => (inBudget(settings) ? removeFromBudget(repo, deck) : turnGoalOff(repo, deck)))
      .catch((e) => { Alert.alert("Couldn't turn the goal off", failureText(e, { next: 'Try again.' })); })
      .finally(() => { setAttempt((n) => n + 1); refresh().catch(() => undefined); });
  };

  const toggle = (on: boolean) => {
    if (loading) return;
    if (!on) { save({ ...settings, gateCap: undefined }); setError(undefined); return; }
    const parsed = parseGateCap(capText);
    // A goal and a gate are never both on: the goal goes, and what it replaced is put back first.
    const base = hasGoal(settings) ? goalTurnedOff(settings, target).settings : settings;
    if (hasGoal(settings)) turnGoalOffHere();
    save({ ...base, gateCap: 'cap' in parsed ? parsed.cap : DEFAULT_GATE_CAP });
    if (!('cap' in parsed)) setCapText(String(DEFAULT_GATE_CAP));
    setError(undefined);
  };

  const commitCap = () => {
    if (settings.gateCap === undefined) return;
    const parsed = parseGateCap(capText);
    if ('error' in parsed) { setError(parsed.error); return; }
    setError(undefined);
    if (parsed.cap !== settings.gateCap) save({ ...settings, gateCap: parsed.cap });
  };

  // Leaving with a cap still being typed saves it first, once the save has landed so the deck list
  // reads it. A cap that can't be used keeps the screen open with its reason, rather than being dropped.
  const typing = settings.gateCap !== undefined && capText !== String(settings.gateCap);
  usePreventRemove(typing, ({ repeat }) => {
    const parsed = parseGateCap(capText);
    if ('error' in parsed) { setError(parsed.error); return; }
    setError(undefined);
    save({ ...settings, gateCap: parsed.cap });
    saving.current.then(repeat);
  });

  const on = settings.gateCap !== undefined;
  const target = goalTarget(deck, settings, params);
  const name = deck.split('::').pop();
  // The daily goal comes first, right under the title, when the deck can have one; the gate follows.
  const goalShown = !filtered && !!target;
  // A change to the daily time budget, queued behind the saves before it, then the screen and the deck list read back.
  const queueBudget = (job: () => Promise<void>) => {
    saving.current = saving.current
      .then(job)
      .catch((e) => { Alert.alert("Couldn't change the daily time budget", failureText(e, { next: 'Try again.' })); })
      .finally(() => { setAttempt((n) => n + 1); refresh().catch(() => undefined); });
  };
  // What Shared does here: only a deck in the Anki collection can be in the budget, since its weight is kept there.
  const share: BudgetShare | undefined = target === 'anki' ? {
    join: () => queueBudget(async () => {
      if (!(await repo.ankiTimeBudget())) await turnBudgetOn(repo, DEFAULT_BUDGET_MINUTES);
      await addToBudget(repo, deck, DEFAULT_BUDGET_LEVEL);
    }),
    setLevel: (level) => queueBudget(() => setBudgetLevel(repo, deck, level)),
    leaveFor: (patch) => queueBudget(async () => {
      await removeFromBudget(repo, deck);
      const left = (await repo.listDeckSettings()).get(deck) ?? {};
      await repo.saveDeckSettings(deck, { ...left, ...patch });
      await tuneDeck(repo, deck);
    }),
    open: () => router.push('/time-budget'),
  } : undefined;
  const gateSection = (
    <Section footer={(
      <>
        <Help>{`A card stops counting once its next review is ${GURU_INTERVAL_DAYS} days or more away, and counts again if you forget it. New cards also stay within this deck's daily new card limit. Limits set on its subdecks don't apply.`}</Help>
        {inProgress !== undefined ? <Help>{inProgress === 1 ? '1 card is' : `${inProgress} cards are`} in progress in this deck and its subdecks now.</Help> : null}
      </>
    )}>
      <Group>
        <SwitchRow
          first
          label="Limit cards in progress"
          hint="Show new cards only while fewer than this many cards in this deck and its subdecks are in progress."
          value={on}
          onValueChange={toggle}
        />
        {on ? (
          <NumberRow
            label="Maximum cards in progress"
            value={capText}
            onChangeText={(v) => { setCapText(v); setError(undefined); }}
            onEndEditing={commitCap}
            error={error}
          />
        ) : null}
      </Group>
    </Section>
  );
  const onChange = (patch: DeckSettings) => { if (!loading) save({ ...settings, ...patch }); };
  const withThis = new Map(all).set(deck, settings);
  // One setting's page, or the rows that open them.
  const body = page === 'goal' ? (goalShown ? <DeckDailyGoal deck={deck} maintaining={maintaining} settings={settings} target={target} onChange={onChange} retune={retune} hold={limitHold(deck, withThis, params)} raiseLimit={raiseHere} turnOff={turnGoalOffHere} budget={budget} share={share} /> : null)
    : page === 'gate' ? gateSection
    : page === 'tagged' ? <DeckPriorityOptions deck={deck} notes={allNotes} all={withThis} onChange={onChange} />
    : page === 'fonts' ? <DeckFontOptions deck={deck} scripts={scripts} all={withThis} onChange={onChange} />
    : page === 'forms' ? <DeckFormsPractice deck={deck} />
    : page === 'lookalikes' ? <DeckLookalikes deck={deck} all={withThis} onChange={onChange} />
    : (
      <>
        <Group>
          {goalShown ? <NavRow first label="Daily goal" value={goalValue(settings)} onPress={() => onPage('goal')} /> : null}
          <NavRow first={!goalShown} label="Limit cards in progress" value={gateValue(settings)} onPress={() => onPage('gate')} />
          {!filtered && hasPreset ? <NavRow label="Anki options" onPress={onAnkiOptions} /> : null}
        </Group>
        {!filtered && !hasPreset ? <DeckDailyLimits settings={settings} onChange={onChange} maintaining={maintaining} newSetByGoal={settings.dailyGoal !== undefined && target === 'own'} /> : null}
        {filtered ? null : (
          <Group>
            <NavRow first label="Custom study" onPress={onCustomStudy} />
            {/* Only a deck named after a language with skill cards (not Toki Pona's, which has no voices, or a trivia deck): the screen has nothing to offer the others. */}
            {languageOfDeck(deck) ? <NavRow label="Skill cards" onPress={onSkillCards} /> : null}
            {hasEarCards(deck, allNotes) ? <NavRow label="Ear training" onPress={onEarTraining} /> : null}
            <NavRow label="Browse cards" onPress={onBrowse} />
            {onNativeRecordings && nativeApplies ? <NavRow label="Native recordings" onPress={onNativeRecordings} /> : null}
          </Group>
        )}
        {!filtered && hasDrills(deck, allNotes) ? <DeckDrillLimit deck={deck} all={withThis} params={params} onChange={onChange} maintaining={maintaining} /> : null}
        <DeckStudyingRows deck={deck} all={withThis} onChange={onChange} onPage={onPage} />
        <DeckWordRows deck={deck} formsApply={formsApply} compoundsApply={compoundsApply} waitApplies={waitApplies} sentencesApply={listeningApplies && !!reader.api} aspectApplies={aspectApplies} all={withThis} onChange={onChange} onPage={onPage} />
        {filtered || loading ? null : <DeckRecordings repo={repo} deck={deck} recorder={recorder} />}
      </>
    );
  return (
    <Screen title={page ? DECK_OPTION_PAGES[page] : name} floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}>
      {loading && loadError ? <Loading error={loadError} onRetry={() => setAttempt((n) => n + 1)} /> : (
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingTop: space.s, paddingBottom: bottomPadding }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
        <TableSheet><SheetBody gap={space.l}><Form loading={loading} gap={space.l}>{body}</Form></SheetBody></TableSheet>
      </ScrollView>
      )}
    </Screen>
  );
}
