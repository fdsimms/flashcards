import React, { useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { ApiError } from '../../reader/api';
import type { Steer, SteerState } from '../../reader/steer';
import { ErrorNote, Icon, Segments, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { WorkingMark } from '../WorkingMark';

export function useSteer<T>(steer: Steer<T>): SteerState<T> {
  return useSyncExternalStore(steer.subscribe, steer.get);
}

/**
 * A row of the end view's "For the next ones" card: its name, "Saving" then "Saved" beside it once
 * tapped, the choice, and whatever explains it.
 */
export function ReadSteerRow<T extends string>({ label, options, state, onChange, children }: {
  label: string;
  options: { value: T; label: string }[];
  state: SteerState<T>;
  onChange: (value: T) => void;
  children?: React.ReactNode;
}) {
  const c = useTheme();
  const small = { ...type.footnote, color: c.textSecondary };
  return (
    <View style={{ gap: space.xs }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s }}>
        <Text style={small}>{label}</Text>
        {state.status === 'saved' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <Icon name="checkmark" size={11} color={c.goodInk} weight="semibold" />
            <Text style={{ ...type.footnote, color: c.goodInk }}>Saved</Text>
          </View>
        ) : state.status === 'saving' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
            <WorkingMark />
            <Text style={small}>Saving</Text>
          </View>
        ) : null}
      </View>
      <Segments<T> options={options} value={state.step} onChange={onChange} />
      {children}
      {state.failed ? <ErrorNote message={state.failed instanceof ApiError ? state.failed.message : "Couldn't save that. Try again."} /> : null}
    </View>
  );
}
