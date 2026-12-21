import type { SFSymbol } from 'expo-symbols';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, ScrollView, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseSpotQuery, spotResults, wordActions, type SpotItem, type SpotTint } from '../../core/spotlight';
import { haptic } from '../haptics';
import { Chip, ErrorNote, Group, Help, Icon, NavRow, SectionTitle, Text, TextButton, TextInput } from '../kit';
import { hairline, lift, radius, smooth, space, type, useTheme, type Colors } from '../theme';
import { useKeyboardInset } from '../useKeyboardInset';
import { clearRecents, loadRecents } from './recents';
import { useSpotlightOpen } from './useSpotlightOpen';
import { useSpotlightSources } from './useSpotlightSources';

/** How far the results are pulled past their top before letting go closes the search. */
const CLOSE_PULL = 60;
/** The card's widest, on an iPad. */
const MAX_WIDTH = 640;

const tintOf = (c: Colors, tint: SpotTint): string =>
  ({ deck: c.accent, video: c.again, podcast: c.violet, read: c.teal, practice: c.orange, app: c.indigo })[tint];

/** A row's round button, by what it does. */
const QUICK_ICON = { play: 'play.fill', study: 'rectangle.stack.fill' } as const;

/**
 * The pull-down search: a card over the tab it was pulled from. With nothing typed it offers what
 * to carry on with, shortcuts and recent searches; typing searches everything (useSpotlightSources).
 */
export function Spotlight() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const keyboard = useKeyboardInset();
  const [typed, setTyped] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [recents, setRecents] = useState<string[]>([]);
  useEffect(() => { loadRecents().then(setRecents); }, []);

  const { items, notes, resume, hasReader, hasSync } = useSpotlightSources(typed);
  const { go, close, problem, reading } = useSpotlightOpen(typed);
  const { verb, text } = parseSpotQuery(typed);
  const results = useMemo(() => spotResults(items, notes, typed, expanded), [items, notes, typed, expanded]);
  const actions = useMemo(() => wordActions(typed, hasReader), [typed, hasReader]);
  // A word the app has nothing by the name of is most likely one to add, so what can be done with it comes first.
  const actionsFirst = !results.top && results.sections.every((s) => s.group === 'note');

  const retype = (value: string) => {
    setTyped(value);
    setExpanded(false);
  };

  // What Return opens: the first thing on screen.
  const first = results.top ?? (actionsFirst && actions[0]) ?? results.sections[0]?.items[0] ?? actions[0];

  // As QuickSearch in dundundun: a tap outside puts the keyboard away first, then closes.
  const outside = () => (Keyboard.isVisible() ? Keyboard.dismiss() : close());

  const onScrollEndDrag = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (e.nativeEvent.contentOffset.y < -CLOSE_PULL) close();
  };

  const row = (item: SpotItem, index: number) => (
    <NavRow
      key={item.id}
      first={index === 0}
      label={item.title}
      detail={item.detail}
      artwork={item.art}
      icon={{ name: item.icon as SFSymbol, color: tintOf(c, item.tint) }}
      action={item.quick ? { icon: QUICK_ICON[item.quick.kind], label: item.quick.label, onPress: () => void go(item.quick!.go) } : undefined}
      onPress={() => void go(item.go)}
    />
  );

  const section = (title: string, list: readonly SpotItem[], key: string = title) => (
    <View key={key} style={{ gap: space.s }}>
      <SectionTitle>{title}</SectionTitle>
      <Group>{list.map(row)}</Group>
    </View>
  );

  const doSection = actions.length ? section('Do', actions, 'do') : null;

  const show = results.top?.quick?.go.type === 'latest' ? results.top.quick.go.show : undefined;

  const shortcuts = (): React.ReactNode => {
    const deck = items.find((i) => i.group === 'deck' && i.quick?.kind === 'study');
    const video = resume.find((i) => i.tint === 'video');
    return (
      <View style={{ gap: space.s }}>
        <SectionTitle>Shortcuts</SectionTitle>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          {deck?.quick ? <Chip icon="rectangle.stack.fill" label={deck.quick.label} onPress={() => void go(deck.quick!.go)} /> : null}
          <Chip icon="plus" label="Quick add" onPress={() => void go({ type: 'push', path: '/quick-add' })} />
          {video ? <Chip icon="play.fill" label="Resume video" onPress={() => void go(video.go)} /> : null}
          {hasSync ? <Chip icon="arrow.triangle.2.circlepath" label="Sync now" onPress={() => void go({ type: 'sync' })} /> : null}
          <Chip icon="chart.bar.fill" label="Stats" onPress={() => void go({ type: 'push', path: '/stats' })} />
        </View>
      </View>
    );
  };

  const empty = !text;
  const nothing = !empty && !results.top && !results.sections.length;
  const cardTop = insets.top + space.s;

  return (
    <View style={{ flex: 1 }}>
      <Pressable onPress={outside} accessibilityRole="button" accessibilityLabel="Close search" style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} />
      <View
        accessibilityViewIsModal
        onAccessibilityEscape={close}
        style={{
          position: 'absolute', top: cardTop, alignSelf: 'center', width: '100%', maxWidth: MAX_WIDTH, paddingHorizontal: space.m,
          maxHeight: height - cardTop - (keyboard || insets.bottom) - space.m,
        }}
      >
        <View style={{ flexShrink: 1, backgroundColor: c.bg, borderRadius: radius.xl, ...smooth, borderWidth: hairline, borderColor: c.border, ...lift(c, 'high') }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s, borderBottomWidth: hairline, borderBottomColor: c.border }}>
            <Icon name="magnifyingglass" size={18} color={c.textSecondary} />
            <TextInput
              autoFocus
              value={typed}
              onChangeText={retype}
              placeholder="Search Franki"
              placeholderTextColor={c.textSecondary}
              accessibilityLabel="Search Franki"
              autoCorrect={false}
              autoCapitalize="none"
              returnKeyType="go"
              clearButtonMode="while-editing"
              onSubmitEditing={() => { if (first) void go(first.go); }}
              style={{ ...type.body, flex: 1, color: c.text, paddingVertical: space.s }}
            />
            {reading ? <ActivityIndicator color={c.textSecondary} /> : null}
            <TextButton label="Cancel" onPress={close} />
          </View>
          <ScrollView
            style={{ flexGrow: 0, flexShrink: 1 }}
            contentContainerStyle={{ padding: space.l, gap: space.l }}
            keyboardShouldPersistTaps="handled"
            alwaysBounceVertical
            onScrollEndDrag={onScrollEndDrag}
          >
            {problem ? <ErrorNote message={problem} /> : null}
            {empty ? (
              <>
                {resume.length ? section('Jump back in', resume) : null}
                {shortcuts()}
                {recents.length ? (
                  <View style={{ gap: space.s }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <SectionTitle>Recent</SectionTitle>
                      <TextButton label="Clear" accessibilityLabel="Clear recent searches" onPress={() => { haptic.tap(); clearRecents(); setRecents([]); }} />
                    </View>
                    <Group>
                      {recents.map((q, i) => (
                        <NavRow key={q} first={i === 0} label={q} icon={{ name: 'clock', color: c.textTertiary }} onPress={() => retype(q)} />
                      ))}
                    </Group>
                  </View>
                ) : null}
              </>
            ) : (
              <>
                {actionsFirst ? doSection : null}
                {results.top ? (
                  <View style={{ gap: space.s }}>
                    <SectionTitle>Top hit</SectionTitle>
                    <Group>{row(results.top, 0)}</Group>
                    {show ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
                        <Chip icon="play.fill" label="Play latest" onPress={() => void go({ type: 'latest', show, later: false })} />
                        <Chip icon="text.line.last.and.arrowtriangle.forward" label="Play Later" accessibilityLabel="Play the latest episode later" onPress={() => void go({ type: 'latest', show, later: true })} />
                      </View>
                    ) : null}
                  </View>
                ) : null}
                {results.sections.map((s) => section(s.title, s.items, s.group))}
                {results.more ? <TextButton label="See all results" onPress={() => setExpanded(true)} /> : null}
                {nothing && verb ? <Help>No matches.</Help> : null}
                {notes.length && verb !== 'study' && verb !== 'play' ? (
                  <Group><NavRow first label="Show all in Browse" icon={{ name: 'rectangle.and.text.magnifyingglass', color: c.indigo }} onPress={() => void go({ type: 'push', path: '/browse', params: { search: text } })} /></Group>
                ) : null}
                {actionsFirst ? null : doSection}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </View>
  );
}
