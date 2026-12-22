// The daily reading tasks: which languages another app (dundundun) adds a Read & Listen task for
// each day. The server chooses (server/reader read_plan.py, docs/read-and-listen/architecture.md,
// Status); this is what the settings screen says about the choice.
import type { DailyTaskMode, GlossLanguage, Settings } from './api';
import type { Maintaining } from '../core/maintaining';
import { glossInfo, spokenLanguage, TEXT_LANGUAGE_ORDER } from './languages';

export const DAILY_MODES: { value: DailyTaskMode; label: string }[] = [
  { value: 'daily', label: 'Every day' },
  { value: 'rotate', label: 'Rotate' },
  { value: 'off', label: 'Off' },
];

/** Whether a language gets no daily task because it's being maintained; Toki Pona has no such choice. */
export function noTasksIn(maintaining: Maintaining, language: GlossLanguage): boolean {
  const spoken = spokenLanguage(language);
  return !!spoken && maintaining.has(spoken);
}

/** What a language being maintained says under its name: its choice is kept and does nothing until it's Learning again (the server's read_plan.py). */
export const NO_TASKS_WHILE_MAINTAINING = 'No tasks while maintaining. Goes back to this when you switch to Learning.';

export const ROTATE_COUNT_RANGE = { min: 1, max: 10 };

/** A language's mode: the one chosen, else Rotate (Off for Toki Pona), as the server reads a language nobody chose. */
export function dailyModeOf(settings: Pick<Settings, 'daily_tasks'>, language: GlossLanguage): DailyTaskMode {
  return settings.daily_tasks?.[language] ?? (language === 'tok' ? 'off' : 'rotate');
}

export function dailyModeLabel(mode: DailyTaskMode): string {
  return DAILY_MODES.find((m) => m.value === mode)?.label ?? mode;
}

/** `count` kept within what the stepper offers. */
export function clampRotateCount(count: number): number {
  return Math.min(ROTATE_COUNT_RANGE.max, Math.max(ROTATE_COUNT_RANGE.min, Math.round(count)));
}

/**
 * The line under the settings row: the Every day languages by name, then how many rotating
 * languages get a task a day. Null from a server older than the setting, so the row says nothing
 * it doesn't know. A language being maintained gets no task, so it isn't in either.
 */
export function dailyTasksSummary(
  settings: Pick<Settings, 'daily_tasks' | 'daily_rotate_count'> | null | undefined,
  maintaining: Maintaining,
): string | null {
  if (!settings?.daily_tasks) return null;
  const learning = TEXT_LANGUAGE_ORDER.filter((l) => !noTasksIn(maintaining, l));
  const daily = learning.filter((l) => dailyModeOf(settings, l) === 'daily').map((l) => glossInfo(l).name);
  const rotating = learning.filter((l) => dailyModeOf(settings, l) === 'rotate').length;
  const parts: string[] = [];
  if (daily.length) parts.push(`${daily.join(', ')} every day`);
  if (rotating) {
    const turns = Math.min(settings.daily_rotate_count ?? 1, rotating);
    parts.push(`${turns} rotating a day`);
  }
  return parts.length ? parts.join(', ') : 'No daily tasks';
}
