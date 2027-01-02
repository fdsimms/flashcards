import { Stack } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { TabPlayer } from './reader/TabPlayer';
import { useStackScreenOptions } from './stackOptions';

/** A tab's own stack, so its screen gets the native header, with the player over its bottom edge (TabPlayer). */
export function TabStack() {
  return (
    <View style={{ flex: 1 }}>
      <Stack screenOptions={useStackScreenOptions()} />
      <TabPlayer />
    </View>
  );
}
