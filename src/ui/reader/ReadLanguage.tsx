import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import {
  ApiError, type Api, type DifficultyLevel, type Progress, type Settings, type SettingsChange, type StretchWords,
} from '../../reader/api';
import { LEVEL_HELP, LEVEL_OPTIONS, levelOf } from '../../reader/difficulty';
import { grammarSummary } from '../../reader/grammar';
import { deckOf, glossInfo, splitDecks, spokenLanguage } from '../../reader/languages';
import { DEFAULT_REGISTER, REGISTER_LEVELS, type RegisterLevel } from '../../reader/registerLevel';
import { describeProgress } from '../../reader/progress';
import { voicesSummary } from '../../reader/voiceSlots';
import { Form, Unread } from '../Ghost';
import { ErrorNote, Group, Help, NavRow, Screen, Section, SECTION_GAP, Segments, Select, SwitchRow, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { SettingAnchor, SettingFocus, useSettingFocus } from '../settingFocus';
import { CommonWords } from './ReadCommonWords';
import { LevelCard } from './ReadLevel';
import { space, type, useTheme } from '../theme';

/** What the page is drawn from while it loads: only its shape shows. */
const SAMPLE_SETTINGS: Settings = { stretch_words: 'topic', lines: 8, form: 'story', language: 'es', decks: {} as Settings['decks'], voices: {} as Settings['voices'], common: { es: 1000 } };
const SAMPLE_PROGRESS: Progress = { days: 30, finished: 24, median_coverage: 0.94, check: { texts: 20, right: 60, asked: 80 }, next: { floor: 0.92, stretch: 4, story_stretch: 5 } };

/** The card a change was made in, where its failure is shown. */
type FailureArea = 'words' | 'stretch' | 'difficulty' | 'register';

/**
 * One language's Read & Listen settings, the ones set once and rarely changed
 * (docs/read-and-listen/architecture.md, Shelf): its deck, common words, voices and grammar,
 * practice words, text difficulty, and how reading is going, under the card for Your level.
 * Opened from the shelf's gear button; the language is the one the shelf is showing.
 */
export function ReadLanguage({ api, known, deckNames, setting, onSettings, onVoices, onGrammar, onVocabCheck, onLevel }: {
  api: Api;
  /** The settings as the app last had them: which language it is and what it has are drawn from them until they're read. */
  known: Settings | null;
  /** The setting Settings' search opened the screen for (a `SettingsEntry.id`): the screen scrolls to it. */
  setting?: string;
  /** Franki's decks, to choose the language's deck from. */
  deckNames: string[];
  /** The settings as the server has them, each time they load or change. */
  onSettings: (settings: Settings) => void;
  onVoices: () => void;
  onGrammar: () => void;
  /** The vocabulary check, which suggests the common-words setting. */
  onVocabCheck: () => void;
  /** Your level, from the card at the top. */
  onLevel: () => void;
}) {
  const [read, setSettings] = useState<Settings | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [noProgress, setNoProgress] = useState(false);
  const [grammar, setGrammar] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A change that failed, shown in the card it was made in rather than at the top, out of sight.
  const [failed, setFailed] = useState<{ at: FailureArea; message: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await api.settings();
      setSettings(s);
      onSettings(s);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load these settings.");
    }
    api.progress().then(setProgress, () => setNoProgress(true));
    api.grammar().then((g) => setGrammar(grammarSummary(g.points)), () => undefined);
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps -- onSettings is the app's setter
  // Not only on mount: the vocabulary check (and the voices and grammar screens) open on top of this
  // one, so a setting they change is only known to the server until this asks again.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Each change is numbered, so only the latest one's answer (or failure) is shown.
  const settingSeq = useRef(0);
  const change = async (update: SettingsChange, at: FailureArea) => {
    if (!read) return;
    const settings = read;
    const before = settings;
    const mine = ++settingSeq.current;
    // A Toki Pona deck is kept apart from the spoken languages' (`glossOnlyDecks`), as the server's answer will have it.
    const picked = update.decks ? splitDecks(update.decks as Record<string, string>) : undefined;
    setSettings({
      ...settings, ...update,
      decks: { ...settings.decks, ...picked?.decks },
      ...(picked?.glossOnlyDecks ? { glossOnlyDecks: { ...settings.glossOnlyDecks, ...picked.glossOnlyDecks } } : {}),
      voices: settings.voices, cast: settings.cast, common: { ...settings.common, ...update.common },
      ...(update.leech_words ? { leech_words: { ...settings.leech_words, ...update.leech_words } } : {}),
    });
    setFailed(null);
    try {
      const saved = await api.updateSettings(update);
      if (mine !== settingSeq.current) return;
      setSettings(saved);
      onSettings(saved);
    } catch (e) {
      if (mine !== settingSeq.current) return;
      setSettings(before);
      setFailed({ at, message: e instanceof ApiError ? e.message : "Couldn't change that setting. Try again." });
    }
  };

  // Text difficulty, from the next text written. The answer is the target new texts are written at, and the choice shows
  // meanwhile, going back if that fails. An answer to an earlier choice that arrives after a later one's is dropped.
  const [picking, setPicking] = useState<DifficultyLevel | null>(null);
  const difficultySeq = useRef(0);
  const difficultyRead = useRef(0);
  const chooseDifficulty = async (level: DifficultyLevel) => {
    if (!progress || (picking ?? levelOf(progress.next.floor)) === level) return;
    const mine = ++difficultySeq.current;
    setPicking(level);
    setFailed(null);
    try {
      const next = await api.setDifficulty(level);
      if (mine < difficultyRead.current) return;
      difficultyRead.current = mine;
      setProgress((p) => (p ? { ...p, next } : p));
    } catch (e) {
      if (mine !== difficultySeq.current) return;
      setFailed({ at: 'difficulty', message: e instanceof ApiError ? e.message : "Couldn't change the text difficulty. Try again." });
    } finally {
      if (mine === difficultySeq.current) setPicking(null);
    }
  };

  const loading = !read;
  const settings = read ?? known ?? SAMPLE_SETTINGS;
  const language = settings.language;
  const name = read || known ? glossInfo(language).name : '';
  // Toki Pona has no voices, so no voices or grammar rows and no common-words setting.
  const spoken = spokenLanguage(language);
  const voices = spoken ? settings.voices?.[spoken] : undefined;
  const failure = (at: FailureArea) => (failed?.at === at ? <ErrorNote message={failed.message} /> : null);

  const focus = useSettingFocus(setting);
  return (
    <Screen title={name ? `${name} settings` : 'Settings'}>
      <SheetScroll gap={SECTION_GAP} {...focus.scrollProps} keyboardShouldPersistTaps="handled">
        {error ? <ErrorNote message={error} onRetry={load} /> : null}

        <SettingFocus value={focus.found}>
        {/* Outside the form: it reads its own figures, once. */}
        {name && !(loading && error) ? <LevelCard api={api} language={language} onOpen={onLevel} /> : null}
        {loading && error ? null : (
          <Form loading={loading} gap={SECTION_GAP}>
            <Section
              title={spoken ? 'Words and voices' : 'Words'}
            >
              <View style={{ gap: space.m }}>
                {/* `decks` is missing from a server older than the deck setting. */}
                {settings.decks ? (
                  <>
                    <Select
                      first
                      label="Deck"
                      options={deckNames.includes(deckOf(settings, language) ?? '') ? deckNames : [deckOf(settings, language) ?? '', ...deckNames]}
                      value={deckOf(settings, language) ?? ''}
                      onChange={(deck) => change({ decks: { [language]: deck } }, 'words')}
                    />
                    <Help>Words come from this deck and its subdecks. Texts already waiting were written from the old one.</Help>
                  </>
                ) : null}
                <CommonWords settings={settings} onChange={(count) => change({ common: { [language]: count } }, 'words')} />
                {failure('words')}
              </View>
              {spoken ? (
                <Group>
                  {/* Thai counts only its deck, so it has no common words to check. */}
                  {settings.common?.[spoken] !== undefined ? (
                    <NavRow first label="Vocabulary check" detail="20 questions to see how many common words you know" onPress={onVocabCheck} />
                  ) : null}
                  <NavRow first={settings.common?.[spoken] === undefined} label="Voices" detail={voicesSummary(voices) ?? 'The voices texts are read in'} onPress={onVoices} />
                  <NavRow label="Grammar" detail={grammar ?? 'Practice or avoid'} onPress={onGrammar} />
                </Group>
              ) : null}
            </Section>

            <Section
              title="Practice words"
            >
              <Segments<StretchWords>
                options={[{ value: 'topic', label: 'Fit the text' }, { value: 'any', label: 'Any word' }]}
                value={settings.stretch_words}
                onChange={(stretch_words) => change({ stretch_words }, 'stretch')}
              />
              <View style={{ gap: space.s }}>
                {failure('stretch')}
                <Unread>
                <Help>
                  {settings.stretch_words === 'topic'
                    ? 'From your newer cards and today\'s reviews, picked to fit each text. A card due today is used only after you review it.'
                    : "Any of your newer cards and today's reviews, even ones that don't fit the text. A card due today is used only after you review it."}
                </Help>
                </Unread>
              </View>
              {settings.leech_words ? (
                <Group>
                  <SwitchRow
                    first
                    label="Work in leeches"
                    hint={settings.stretch_words === 'topic'
                      ? 'Offers one leech you are still studying to each new text and series episode. It is used only when it fits the story. A leech you suspended is left out.'
                      : 'Includes one leech you are still studying in each new text and series episode, even when it does not fit the story. A leech you suspended is left out.'}
                    value={settings.leech_words[language] === true}
                    onValueChange={(on) => change({ leech_words: { [language]: on } }, 'stretch')}
                  />
                </Group>
              ) : null}
            </Section>

            <SettingAnchor id="register">
            <Section
              title="Register"
              footer={(
                <>
                  {failure('register')}
                  <Unread>
                  <Help>
                    {`${REGISTER_LEVELS.find((l) => l.value === (settings.register ?? DEFAULT_REGISTER))!.help} For what Claude writes from now on. A cram or a scene can choose its own.`}
                  </Help>
                  </Unread>
                </>
              )}
            >
              <Segments<RegisterLevel>
                options={REGISTER_LEVELS.map((l) => ({ value: l.value, label: l.label }))}
                value={settings.register ?? DEFAULT_REGISTER}
                onChange={(register) => change({ register }, 'register')}
              />
            </Section>
            </SettingAnchor>

            {progress || !noProgress ? (
              <Form loading={!progress} gap={SECTION_GAP}>
                <Section
                  title="Text difficulty"
                  footer={(
                    <>
                      {failure('difficulty')}
                      <Help>{LEVEL_HELP}</Help>
                    </>
                  )}
                >
                  <Segments<DifficultyLevel>
                    options={LEVEL_OPTIONS}
                    value={picking ?? levelOf((progress ?? SAMPLE_PROGRESS).next.floor)}
                    onChange={chooseDifficulty}
                  />
                </Section>
                <Section
                  title="Reading stats"
                >
                  <ProgressCard progress={progress ?? SAMPLE_PROGRESS} />
                </Section>
              </Form>
            ) : null}
          </Form>
        )}
        </SettingFocus>
      </SheetScroll>
    </Screen>
  );
}

function ProgressCard({ progress }: { progress: Progress }) {
  const c = useTheme();
  const { headline, detail, next } = describeProgress(progress);
  return (
    <View style={{ gap: space.xs }}>
      <Unread>
        <Text style={{ ...type.headline, color: c.text }}>{headline}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{detail}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{next}</Text>
      </Unread>
    </View>
  );
}
