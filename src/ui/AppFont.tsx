import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';
import { availableFont, availableFonts } from '../core/fontDownloads';
import { englishRuns } from '../core/englishRuns';
import { DEFAULT_FONT_SETTINGS, languageChoice, launchFont, resolveFontFace, type AppFont, type FontSettings } from '../core/fonts';
import type { Repo } from '../db/repo';
import { useFontDownloads, type FontDownloads } from './useFontDownloads';
import { useTheme } from './theme';

/**
 * The app's font (Settings, Font): every `Text` and `TextInput` draws in it, and a card shows its own
 * (`CardFontScope`).
 *
 * `Text` and `TextInput` are replaced on the `react-native` module object by wrappers that read the font
 * from context, so no screen has to say which font it's in, and one added later is already in it. That
 * works because Metro compiles `import { Text } from 'react-native'` to a member access made when the
 * screen renders, not a binding taken when it's imported. Code that took `Text` at module scope with
 * `require` would miss it; there is none.
 *
 * Text marked with `accessibilityLanguage` (a phrase in the language being learned) draws in that
 * language's font when Settings, Font or a Text menu chose one (`FontSettings.languages`), over the
 * app's. That is how the Practice tools get it without each naming the font.
 *
 * Rule: a style that sets `fontFamily` at all (even to `undefined`, which means the system font) is left
 * alone, so a face a screen names itself (Prompt for loopless Thai, a font row's own preview) is never
 * replaced. Text that should follow the app's font must leave `fontFamily` out of its style.
 */

/** The font text draws in here: the app's, or a card's inside `CardFontScope`. */
const FontContext = createContext<AppFont>('system');
/** The weight of the `Text` this one is nested in, which it keeps unless it sets its own (as on iOS). */
const InheritedWeight = createContext<TextStyle['fontWeight']>(undefined);
/** How much bigger or smaller than its own size a `Text` draws, inside a card (`CardFontScope`'s `scale`). */
const TextScale = createContext(1);
export const useCardTextScale = () => useContext(TextScale);
/** The font chosen per language, with the fonts on the phone, for text that says which language it's in. */
const LanguageFonts = createContext<{ settings: FontSettings; installed: ReadonlySet<AppFont> } | null>(null);
/** Inside a card, the font its Latin letters take (Settings, Font, "English on Thai cards"); undefined is the card's own. */
const EnglishFont = createContext<AppFont | undefined>(undefined);

type Props = { style?: unknown; children?: React.ReactNode; [key: string]: unknown };
let patched = false;

/** `children` with each Latin run of its strings wrapped in the English face. Elements are left: a nested `Text` does its own. */
function withEnglish(Base: React.ComponentType<Props>, children: React.ReactNode, english: AppFont, weight: TextStyle['fontWeight']): React.ReactNode {
  const face = resolveFontFace(english, weight);
  // `System` by name, and a face with `normal`: a nested Text otherwise keeps its parent's family and weight.
  const style: TextStyle = face ? { fontFamily: face, fontWeight: 'normal' } : { fontFamily: 'System', fontWeight: weight ?? 'normal' };
  return React.Children.map(children, (child) => {
    if (typeof child !== 'string') return child;
    return englishRuns(child).map((run, i) => (run.latin ? <Base key={i} style={style}>{run.text}</Base> : run.text));
  });
}

/** `props` with the style's `fontSize` and `lineHeight` multiplied, so a card's text grows with its Text size. */
function scaledProps(props: Props, scale: number): Props {
  const flat = StyleSheet.flatten(props.style as TextStyle) ?? {};
  if (flat.fontSize === undefined && flat.lineHeight === undefined) return props;
  const size = flat.fontSize === undefined ? {} : { fontSize: Math.round(flat.fontSize * scale * 2) / 2 };
  const line = flat.lineHeight === undefined ? {} : { lineHeight: Math.round(flat.lineHeight * scale * 2) / 2 };
  return { ...props, style: [props.style, size, line] };
}

function applyPatch() {
  if (patched) return;
  patched = true;
  // `require`, not `import * as`: the namespace import is a copy, and what's patched must be the module's own object.
  const RN = require('react-native') as Record<string, React.ComponentType<Props>>;
  for (const name of ['Text', 'TextInput'] as const) {
    const Base = RN[name];
    if (!Base) continue;
    const isText = name === 'Text';
    const WithFont = (rawProps: Props) => {
      const scale = useContext(TextScale);
      const props = isText && scale !== 1 ? scaledProps(rawProps, scale) : rawProps;
      const scoped = useContext(FontContext);
      const languageFonts = useContext(LanguageFonts);
      const tag = props.accessibilityLanguage;
      const chosen = languageFonts && typeof tag === 'string' ? languageChoice(languageFonts.settings, tag) : undefined;
      const font = chosen ? availableFont(chosen, languageFonts!.installed) : scoped;
      const inherited = useContext(InheritedWeight);
      const englishFont = useContext(EnglishFont);
      const english = isText ? englishFont : undefined;
      // The system font is the default: pass straight through, with no flatten and no extra style.
      if (font === 'system' && !english) return <Base {...props} />;
      const flat = StyleSheet.flatten(props.style as TextStyle) ?? {};
      // Any opinion about the family stands (Prompt for loopless Thai). `in`, because `fontFamily: undefined` is one too.
      if ('fontFamily' in flat) return <Base {...props} />;
      const weight = flat.fontWeight ?? inherited;
      const fontFamily = resolveFontFace(font, weight);
      const children = english ? withEnglish(Base, props.children, english, weight) : props.children;
      // The face is the weight: with `fontWeight` left on, iOS would fake a bold over a bold face.
      const text = fontFamily
        ? <Base {...props} style={[props.style, { fontFamily, fontWeight: undefined }]}>{children}</Base>
        : <Base {...props}>{children}</Base>;
      return isText && flat.fontWeight !== undefined ? <InheritedWeight.Provider value={flat.fontWeight}>{text}</InheritedWeight.Provider> : text;
    };
    Object.assign(WithFont, Base); // statics (TextInput.State)
    WithFont.displayName = `AppFont(${name})`;
    Object.defineProperty(RN, name, { configurable: true, enumerable: true, get: () => WithFont });
  }
}

// Runs on import: _layout imports this module before anything renders.
applyPatch();

interface FontValue extends Pick<FontDownloads, 'installed' | 'progress' | 'download' | 'remove'> {
  settings: FontSettings;
  /** The font the app is drawn in now: the chosen one, or the pick made when the app opened, or the system font when its files aren't on the phone. */
  font: AppFont;
  /** Saves the choice, then shows it. Rejects when it couldn't be saved, so the screen can say so. */
  save: (next: FontSettings) => Promise<void>;
}

const Value = createContext<FontValue | null>(null);

export function useFontSettings(): FontValue {
  const v = useContext(Value);
  if (!v) throw new Error('useFontSettings is used outside AppFontScope');
  return v;
}

/**
 * Holds the app's font for everything below it, and the downloaded fonts (src/core/fontDownloads.ts).
 * Shows nothing until the setting is read and the fonts on the phone are registered, so no screen draws in the wrong font first.
 */
export function AppFontScope({ repo, children }: { repo: Repo; children: React.ReactNode }) {
  const c = useTheme();
  const [settings, setSettings] = useState<FontSettings>();
  // The font picked for this launch (random picks happen once the downloaded fonts are known, so one that isn't on the phone isn't picked).
  const [picked, setPicked] = useState<AppFont>();
  const { ready, installed, progress, download, remove } = useFontDownloads();

  useEffect(() => {
    let stale = false;
    repo.fontSettings()
      .catch(() => DEFAULT_FONT_SETTINGS) // a setting that can't be read is no reason to keep the app from opening
      .then((s) => { if (!stale) setSettings(s); });
    return () => { stale = true; };
  }, [repo]);

  useEffect(() => {
    if (settings && ready && picked === undefined) setPicked(launchFont(usable(settings, installed)));
  }, [settings, ready, picked, installed]);

  const save = useCallback(async (next: FontSettings) => {
    await repo.saveFontSettings(next);
    setSettings(next);
    // A random pick holds until the app is opened again, unless the font showing is no longer in the pool.
    setPicked((prev) => (!next.random ? next.font : prev && next.pool.includes(prev) ? prev : launchFont(usable(next, installed))));
  }, [repo, installed]);

  const value = useMemo(
    () => (settings && ready && picked !== undefined ? { settings, font: availableFont(picked, installed), installed, progress, download, remove, save } : undefined),
    [settings, ready, picked, installed, progress, download, remove, save],
  );
  const languageValue = useMemo(() => (settings ? { settings, installed } : null), [settings, installed]);
  if (!value) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <Value.Provider value={value}>
      <FontContext.Provider value={value.font}>
        <LanguageFonts.Provider value={languageValue}>{children}</LanguageFonts.Provider>
      </FontContext.Provider>
    </Value.Provider>
  );
}

/**
 * The font text in `language` (a speech tag or code) is drawn in outside a card: the one chosen for that
 * language, else the app's. Undefined language means the app's. Reader and the Text menus use it, so
 * a choice made in one place is what every other place shows.
 */
export function useLanguageFont(language: string | null | undefined): AppFont {
  const app = useContext(FontContext);
  const languageFonts = useContext(LanguageFonts);
  const chosen = languageFonts ? languageChoice(languageFonts.settings, language) : undefined;
  return chosen && languageFonts ? availableFont(chosen, languageFonts.installed) : app;
}

/** The font text draws in here: the app's, or a card's inside `CardFontScope`. */
export function useFont(): AppFont {
  return useContext(FontContext);
}

/** The settings with only the fonts that can be used now: a random pick comes from the pool's available ones. */
function usable(s: FontSettings, installed: ReadonlySet<AppFont>): FontSettings {
  const pool = availableFonts(s.pool, installed);
  return { ...s, font: availableFont(s.font, installed), pool: pool.length ? pool : [availableFont(s.font, installed)] };
}

/**
 * A card's own font, over the app's, and the size its text is drawn at: what a deck cycling its fonts picked for this card, or the system font when cards don't use the app's.
 * The language fonts are off inside it: `font` already weighs the language's choice below the deck's own (Review's `fontOf`), and text marked
 * `accessibilityLanguage` would otherwise take the language's font over a deck's.
 */
export function CardFontScope({ font, english, scale = 1, children }: {
  font: AppFont;
  /** The font for the card's English, when it has one of its own (Review's `englishOf`). */
  english: AppFont | undefined;
  /** The reader's Text size as a multiplier (`textScale`): what the card's text is drawn at, over its own sizes. */
  scale?: number;
  children: React.ReactNode;
}) {
  return (
    <FontContext.Provider value={font}>
      <LanguageFonts.Provider value={null}>
        <EnglishFont.Provider value={english === font ? undefined : english}>
          <TextScale.Provider value={scale}>{children}</TextScale.Provider>
        </EnglishFont.Provider>
      </LanguageFonts.Provider>
    </FontContext.Provider>
  );
}
