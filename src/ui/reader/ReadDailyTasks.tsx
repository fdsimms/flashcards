import { useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import { ApiError, type Api, type DailyTaskMode, type GlossLanguage, type Settings, type SettingsChange } from '../../reader/api';
import { NONE_MAINTAINED } from '../../core/maintaining';
import { clampRotateCount, DAILY_MODES, dailyModeOf, NO_TASKS_WHILE_MAINTAINING, noTasksIn, ROTATE_COUNT_RANGE } from '../../reader/dailyTasks';
import { flaggedName, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { ErrorNote, Group, Help, Loading, Screen, Section, SECTION_GAP } from '../kit';
import { useMaintaining } from '../maintainingPref';
import { PickerRow, StepperRow } from '../SettingRows';
import { readable, space } from '../theme';

/** The all-languages menu's value while the languages are on different modes. */
const MIXED = 'mixed';

/** Each language's choices; the all-languages row adds Mixed while they differ, which does nothing when picked. */
const MODE_OPTIONS = DAILY_MODES.map((m) => ({ value: m.value as DailyTaskMode | typeof MIXED, label: m.label }));

/**
 * The daily reading tasks: which languages dundundun adds a Read & Listen task for each day. Each
 * language is Every day, Rotate or Off, and a number of the rotating ones get a task a day. The
 * server picks them (docs/read-and-listen/architecture.md, Status); this only sets the rules.
 */
export function ReadDailyTasks({ api, onSettings }: {
  api: Api;
  /** The settings as the server has them, each time they load or change. */
  onSettings: (settings: Settings) => void;
}) {
  const maintaining = useMaintaining() ?? NONE_MAINTAINED;
  const [settings, setSettings] = useState<Settings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const s = await api.settings();
      setSettings(s);
      onSettings(s);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load these settings.");
    }
  }, [api]); // eslint-disable-line react-hooks/exhaustive-deps -- onSettings is the app's setter
  useFocusEffect(useCallback(() => { load(); }, [load]));

  // Each change is numbered, so only the latest one's answer (or failure) is shown.
  const seq = useRef(0);
  const change = async (update: SettingsChange) => {
    if (!settings) return;
    const before = settings;
    const mine = ++seq.current;
    setSettings({
      ...settings,
      daily_tasks: { ...settings.daily_tasks, ...update.daily_tasks },
      daily_rotate_count: update.daily_rotate_count ?? settings.daily_rotate_count,
    });
    setFailed(null);
    try {
      const saved = await api.updateSettings(update);
      if (mine !== seq.current) return;
      setSettings(saved);
      onSettings(saved);
    } catch (e) {
      if (mine !== seq.current) return;
      setSettings(before);
      setFailed(e instanceof ApiError ? e.message : "Couldn't change that setting. Try again.");
    }
  };

  // A server from before the setting doesn't send it, and has nothing to change.
  const supported = settings?.daily_tasks !== undefined;
  const count = settings?.daily_rotate_count ?? 1;
  // The mode every language is on, or null while they differ.
  const modes = settings ? TEXT_LANGUAGE_ORDER.map((l) => dailyModeOf(settings, l)) : [];
  const sharedMode = modes.length && modes.every((m) => m === modes[0]) ? modes[0] : null;
  const setCount = (next: number) => {
    const clamped = clampRotateCount(next);
    if (clamped === count) return;
    change({ daily_rotate_count: clamped });
  };

  return (
    <Screen title="Daily reading tasks">
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: SECTION_GAP }}
      >
        {error ? <ErrorNote message={error} onRetry={load} /> : null}
        {!settings && !error ? <Loading /> : null}
        {settings && !supported ? (
          <Help>Your Read & Listen server hasn't been updated for this yet. It updates itself within about 15 minutes of a new version, so open this again then.</Help>
        ) : null}

        {settings && supported ? (
          <>
            <Section
              title="Each language"
              footer={(
                <Help>
                  Every day: a task each day a text is waiting. Rotate: languages take turns, least recently read first, and reading one yourself counts as its turn.
                </Help>
              )}
            >
              <Group>
                <PickerRow
                  first
                  label="All languages"
                  options={sharedMode === null ? [{ value: MIXED, label: 'Mixed' }, ...MODE_OPTIONS] : MODE_OPTIONS}
                  value={sharedMode ?? MIXED}
                  onChange={(mode) => { if (mode !== MIXED) change({ daily_tasks: Object.fromEntries(TEXT_LANGUAGE_ORDER.map((l) => [l, mode])) }); }}
                />
                {TEXT_LANGUAGE_ORDER.map((language: GlossLanguage) => (
                  <PickerRow
                    key={language}
                    label={flaggedName(language)}
                    hint={noTasksIn(maintaining, language) ? NO_TASKS_WHILE_MAINTAINING : undefined}
                    options={MODE_OPTIONS}
                    value={dailyModeOf(settings, language)}
                    onChange={(mode) => { if (mode !== MIXED) change({ daily_tasks: { [language]: mode } }); }}
                  />
                ))}
              </Group>
            </Section>

            <Section
              title="Rotation"
              footer={(
                <Help>Each day, dundundun adds a Read & Listen task for each language chosen that day.</Help>
              )}
            >
              <Group>
                <StepperRow
                  first
                  label="Rotating languages a day"
                  value={count}
                  min={ROTATE_COUNT_RANGE.min}
                  max={ROTATE_COUNT_RANGE.max}
                  onChange={setCount}
                  spoken={`${count} rotating ${count === 1 ? 'language' : 'languages'} a day`}
                />
              </Group>
            </Section>
            {failed ? <ErrorNote message={failed} /> : null}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}
