import React from 'react';
import { View } from 'react-native';
import { countLine, FILTERS, filterLabel, SORTS, sortLabel, type EpisodeView } from '../../reader/episodeView';
import { showActionSheet } from '../actionSheet';
import { haptic } from '../haptics';
import { Chip, Help, TextButton } from '../kit';
import { space } from '../theme';

/**
 * The line above a show's episodes: Sort and Filter (each a system sheet of its choices) beside Select
 * several, and "23 of 31 episodes" under it while the view leaves some out. A filter that's on is
 * filled, so it's plain why the list is short.
 */
export function EpisodeViewBar({ view, shown, total, selectDisabled, onChange, onSelect }: {
  view: EpisodeView;
  shown: number;
  total: number;
  selectDisabled: boolean;
  onChange: (view: EpisodeView) => void;
  onSelect: () => void;
}) {
  const choose = <T extends string>(title: string, options: readonly { value: T; label: string }[], current: T, pick: (v: T) => void) => {
    haptic.select();
    showActionSheet(
      { title, message: `Now: ${options.find((o) => o.value === current)?.label ?? ''}`, options: [...options.map((o) => o.label), 'Cancel'], cancelButtonIndex: options.length },
      (i) => { const o = options[i]; if (o) { haptic.tap(); pick(o.value); } },
    );
  };
  const count = countLine(shown, total);
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.s }}>
        <Chip label={sortLabel(view.sort)} icon="arrow.up.arrow.down" accessibilityLabel={`Sort: ${sortLabel(view.sort)}`} onPress={() => choose('Sort by', SORTS, view.sort, (sort) => onChange({ ...view, sort }))} />
        <Chip label={filterLabel(view.filter)} icon="line.3.horizontal.decrease" selected={view.filter !== 'all'} accessibilityLabel={`Filter: ${filterLabel(view.filter)}`} onPress={() => choose('Show', FILTERS, view.filter, (filter) => onChange({ ...view, filter }))} />
      </View>
      <TextButton label="Select several" icon="checkmark.circle" onPress={onSelect} disabled={selectDisabled} />
      {count ? <Help>{count}</Help> : null}
    </View>
  );
}
