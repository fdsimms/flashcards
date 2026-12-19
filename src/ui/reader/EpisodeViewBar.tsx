import React from 'react';
import { View } from 'react-native';
import { countLine, progressLine } from '../../reader/episodeView';
import { showActionSheet } from '../actionSheet';
import { haptic } from '../haptics';
import { Chip, Help, Meter, TextButton } from '../kit';
import { space, useTheme } from '../theme';

type Option<T extends string> = { value: T; label: string };

/**
 * The line above a show's episodes, or a playlist's or channel's videos: Sort and Filter (each a system
 * sheet of its choices), Select several beside them where the list has it, and "23 of 31 episodes"
 * under while the view leaves some out. `progress` adds a bar and "157 of 206 watched" above that, for the whole list. A filter that's on is filled, so it's plain why the list is short.
 */
export function EpisodeViewBar<S extends string, F extends string>({ sort, filter, sorts, filters, defaultFilter, onSort, onFilter, shown, total, noun = 'episodes', selectDisabled, onSelect, hideWatched, progress }: {
  sort: S;
  filter: F;
  sorts: readonly Option<S>[];
  filters: readonly Option<F>[];
  /** The filter that shows everything, which isn't drawn as on. */
  defaultFilter: F;
  onSort: (sort: S) => void;
  onFilter: (filter: F) => void;
  shown: number;
  total: number;
  noun?: 'episodes' | 'videos';
  selectDisabled?: boolean;
  /** Leave out for a list that's always being picked from. */
  onSelect?: () => void;
  /** A switch that leaves watched videos out of the list, for a video list. */
  hideWatched?: { on: boolean; onToggle: () => void };
  /** How many of the whole list are watched or played, whatever the view shows. */
  progress?: { done: number; total: number; verb: 'watched' | 'played' };
}) {
  const c = useTheme();
  const choose = <T extends string>(title: string, options: readonly Option<T>[], current: T, pick: (v: T) => void) => {
    haptic.select();
    showActionSheet(
      { title, message: `Now: ${options.find((o) => o.value === current)?.label ?? ''}`, options: [...options.map((o) => o.label), 'Cancel'], cancelButtonIndex: options.length },
      (i) => { const o = options[i]; if (o) { haptic.tap(); pick(o.value); } },
    );
  };
  const sortText = sorts.find((o) => o.value === sort)?.label ?? sorts[0].label;
  const filterText = filters.find((o) => o.value === filter)?.label ?? filters[0].label;
  const count = countLine(shown, total, noun);
  const done = progress ? progressLine(progress.done, progress.total, progress.verb) : null;
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.s }}>
        <Chip label={sortText} icon="arrow.up.arrow.down" accessibilityLabel={`Sort: ${sortText}`} onPress={() => choose('Sort by', sorts, sort, onSort)} />
        <Chip label={filterText} icon="line.3.horizontal.decrease" selected={filter !== defaultFilter} accessibilityLabel={`Filter: ${filterText}`} onPress={() => choose('Show', filters, filter, onFilter)} />
        {hideWatched ? <Chip label="Hide watched" icon="eye.slash" selected={hideWatched.on} accessibilityLabel={hideWatched.on ? 'Hide watched videos, on' : 'Hide watched videos, off'} accessibilityState={{ selected: hideWatched.on }} onPress={() => { haptic.select(); hideWatched.onToggle(); }} /> : null}
      </View>
      {onSelect ? <TextButton label="Select several" icon="checkmark.circle" onPress={onSelect} disabled={selectDisabled} /> : null}
      {progress && done ? <Meter value={progress.done / progress.total} color={c.good} label={done} /> : null}
      {done ? <Help>{done}</Help> : null}
      {count ? <Help>{count}</Help> : null}
    </View>
  );
}
