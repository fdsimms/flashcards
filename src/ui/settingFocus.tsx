import { useNavigation } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import React, { createContext, useCallback, useContext, useEffect, useRef, type ComponentRef } from 'react';
import { View, type LayoutChangeEvent, type ScrollViewInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { space } from './theme';

/**
 * Settings' search opens the page or screen a setting is on with the setting's id
 * (`SettingsEntry.id`, `src/core/settingsPages.ts`) as the `setting` param, and the screen scrolls to
 * that row. The screen spreads `scrollProps` on its ScrollView and wraps its rows in
 * `<SettingFocus value={found}>`; each row search can find is wrapped in `SettingAnchor` with its
 * entry's id. A row that isn't there (switched off, or for another language) is never laid out, and
 * the screen stays at the top.
 */

type Found = (ids: readonly string[], view: ComponentRef<typeof View>) => void;
const FocusContext = createContext<Found | null>(null);

/** Around a screen's rows, with `found` from `useSettingFocus`. */
export const SettingFocus = FocusContext.Provider;

/** Wraps a row (or the group holding several) that a search result can land on. Outside a screen that scrolls to one, it's a plain view. */
export function SettingAnchor({ id, children }: { id: string | readonly string[]; children: React.ReactNode }) {
  const found = useContext(FocusContext);
  const ref = useRef<ComponentRef<typeof View>>(null);
  const ids = typeof id === 'string' ? [id] : id;
  const onLayout = found ? () => { if (ref.current) found(ids, ref.current); } : undefined;
  return <View ref={ref} onLayout={onLayout}>{children}</View>;
}

export function useSettingFocus(setting: string | undefined) {
  const scroll = useRef<ScrollViewInstance>(null);
  const headerHeight = useHeaderHeight();
  const { bottom } = useSafeAreaInsets();
  const viewport = useRef(0);
  const contentHeight = useRef(0);
  const target = useRef<ComponentRef<typeof View> | null>(null);
  const landed = useRef(false);
  const done = useRef(false);

  // Once, after the push has landed (so the header's height has settled) and the row is laid out.
  const go = useRef(() => {});
  go.current = () => {
    const view = target.current;
    const inner = scroll.current?.getInnerViewRef();
    if (done.current || !landed.current || !view || !inner) return;
    done.current = true;
    view.measureLayout(inner, (_x, y, _w, height) => {
      // With `contentInsetAdjustmentBehavior`, the content's top sits at offset -headerHeight.
      const visible = viewport.current - headerHeight - bottom;
      if (y + height <= visible) return;
      const most = contentHeight.current - viewport.current + bottom;
      const offset = Math.min(y - headerHeight - space.l, most);
      scroll.current?.scrollTo({ y: offset, animated: true });
    }, () => undefined);
  };

  // Stable, so the rows under it aren't re-rendered as the header settles.
  const found = useCallback<Found>((ids, view) => {
    if (!setting || !ids.includes(setting)) return;
    target.current = view;
    go.current();
  }, [setting]);

  const navigation = useNavigation();
  useEffect(() => {
    if (!setting) return;
    const land = () => { landed.current = true; go.current(); };
    const listen = navigation.addListener as (event: string, cb: () => void) => () => void;
    const stop = listen.call(navigation, 'transitionEnd', land);
    // In case the transition's end isn't reported (the screen was already showing).
    const timer = setTimeout(land, 700);
    return () => { stop(); clearTimeout(timer); };
  }, [navigation, setting]);

  return {
    found: setting ? found : null,
    scrollProps: {
      ref: scroll,
      onLayout: (e: LayoutChangeEvent) => { viewport.current = e.nativeEvent.layout.height; },
      onContentSizeChange: (_w: number, h: number) => { contentHeight.current = h; },
    },
  };
}
