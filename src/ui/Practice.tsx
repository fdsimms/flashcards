import React, { useEffect, useRef } from 'react';
import { steadyBuild, type SteadyCache } from '../core/steady';
import { Stack } from 'expo-router';
import { ScrollView } from 'react-native';
import type { Api, Language } from '../reader/api';
import { LANGUAGES, flaggedName } from '../reader/languages';
import { needsSound } from '../core/quietMode';
import { TOOLS, TOOL_LANGUAGES, listLanguage, type ToolInfo } from '../tools/tools';
import { useQuiet } from './quietPrefs';
import { FLAG_IMAGES } from './flagImages';
import { useConnectionProblem } from './connection';
import { Group, NavRow, Screen, SECTION_GAP } from './kit';
import { Reveal } from './motion';
import { space, useTheme, readable } from './theme';
import { TOOL_SCREENS } from './tools';
import { useAppLanguage } from './useAppLanguage';
import { usePullToSearch } from './spotlight/usePullToSearch';

/** The Practice tab: small drills outside the decks (src/tools/tools.ts), one row each. */
export function Practice({ onOpen, onCram, onSettings, readerApi, studied }: {
  onOpen: (tool: ToolInfo) => void; onCram: () => void; onSettings: () => void; readerApi: Api | null;
  /** The languages the decks are in, most cards first (`studiedLanguages`): listed first, and the first visit's. */
  studied: Language[];
}) {
  const c = useTheme();
  const quiet = useQuiet();
  const pullToSearch = usePullToSearch();
  const problem = useConnectionProblem();
  const [saved, setLanguage] = useAppLanguage();
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  const language = listLanguage(saved, studied);
  // Before a language is chosen, the one with the most cards is the app's from here on, so the tools and the other tabs open in it too.
  const first = studied[0];
  useEffect(() => { if (!saved && first) setLanguage(language); }, [saved, first]); // eslint-disable-line react-hooks/exhaustive-deps -- the decks' first language is what decides
  const menu = [...studied, ...TOOL_LANGUAGES.filter((l) => !studied.includes(l))];
  const name = LANGUAGES[language].name;
  // Kept while what it shows is the same (src/core/steady.ts): the tab stays mounted under every pushed
  // screen and re-renders on each change to the shared state, and a new toolbar rebuilds its native header.
  const toolbar = steadyBuild(toolbarCache.current, { language, name, menu, setLanguage, onSettings }, (p) => (
    <>
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.Menu icon={FLAG_IMAGES[p.language]} iconRenderingMode="original" accessibilityLabel={`Language: ${p.name}. Change the language`}>
        {p.menu.map((l) => (
          <Stack.Toolbar.MenuAction key={l} isOn={l === p.language} onPress={() => p.setLanguage(l)}>{flaggedName(l)}</Stack.Toolbar.MenuAction>
        ))}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button icon="gearshape" accessibilityLabel="Practice settings" onPress={p.onSettings} />
    </Stack.Toolbar>
    </>
  ));
  return (
    <Screen
      title="Practice"
      toolbar={toolbar}
    >
      <ScrollView refreshControl={pullToSearch} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.xl, gap: SECTION_GAP }}>
        {/* Crams are about the decks' own words, in any language, so they sit apart from the tools. */}
        <Group>
          <NavRow first icon={{ name: 'calendar', color: c.accent }} label="Cram" detail="Plan and practice for a day you'll speak the language, e.g. a lesson or a trip." onPress={onCram} />
        </Group>
        <Group>
          {/* A tool that doesn't come in the chosen language isn't listed. */}
          {TOOLS.filter((tool) => tool.languages.includes(language)).map((tool, i) => {
            // Grammar, Sentences, Situations and One-minute talk need Read & Listen's server, so they're off while it can't be reached.
            // The journal needs it on, but opens offline: an entry written then is held and checked later.
            const needsServer = tool.id === 'sentences' || tool.id === 'situations' || tool.id === 'talk' || tool.id === 'grammar';
            const off = (needsServer && (!readerApi || !!problem)) || (tool.id === 'journal' && !readerApi) || (quiet.active && needsSound(tool.id));
            // The rows settle in one after another the first time the tab opens.
            return (
              <Reveal key={tool.id} delay={i * 30}>
              <NavRow
                first={i === 0}
                icon={{ name: TOOL_SCREENS[tool.id].icon, color: TOOL_SCREENS[tool.id].color(c) }}
                label={tool.title}
                detail={quiet.active && needsSound(tool.id) ? 'Needs sound. Off while Quiet mode is on.' : !off ? tool.summary : !readerApi ? 'Uses Read & Listen. Turn it on in Settings, Read & Listen.' : problem === 'offline' ? "Available when you're back online." : 'Available when your server answers.'}
                disabled={off}
                onPress={() => onOpen(tool)}
              />
              </Reveal>
            );
          })}
        </Group>
      </ScrollView>
    </Screen>
  );
}
