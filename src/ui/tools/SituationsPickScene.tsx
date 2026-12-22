import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View, useColorScheme } from 'react-native';
import { failureText } from '../../core/failure';
import type { Correction, Language, SituationFocus } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { Button, ErrorNote, Group, Loading, NavRow, Text, TextButton, TextInput } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import type { ToolScreenProps } from './index';
import { PracticeCard } from './PracticeCard';
import { ToolScreen } from './ToolScreen';
import { HandsFreeStart } from './HandsFreeBar';
import type { Api } from './SituationsTalk';
import { JustTalkCard } from './JustTalkCard';
import { FromLastTime } from './SituationEarlier';
import type { Memory } from '../../reader/justTalk';
import { loadMemory } from '../../reader/justTalkStorage';

export function PickScene({ tool, api, language, onLanguage, heardOnly, onHeardOnly, focus, earlier, onStart, onJustTalk }: {
  tool: ToolScreenProps['tool'];
  api: Api;
  language: Language;
  onLanguage: (l: Language) => void;
  heardOnly: boolean;
  onHeardOnly: (on: boolean) => void;
  focus?: SituationFocus;
  /** What was corrected last time, which the conversation brings back. */
  earlier: readonly Correction[];
  /** `handsFree`: Talk hands-free was tapped rather than Start. */
  onStart: (scene: string, handsFree: boolean) => void;
  /** Just talk, above the scenes (JustTalkCard); left out when the scenes practice a grammar topic. */
  onJustTalk?: (handsFree: boolean) => void;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const [own, setOwn] = useState('');
  const [typing, setTyping] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const [scenes, setScenes] = useState<{ language: Language; names: string[] } | null>(null);
  const [at, setAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const motion = useRef<CardMotion | null>(null);
  const [memory, setMemory] = useState<Memory | null>(null);
  // Read again whenever Situations comes back into view, so what was forgotten or kept since shows.
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadMemory().then((m) => { if (live) setMemory(m); });
    return () => { live = false; };
  }, []));
  useEffect(() => {
    let live = true;
    setError(null);
    api.situationScenes(language)
      .then((names) => { if (live) { const some = names.slice(0, 12); setScenes({ language, names: some }); setAt(some.length ? Math.floor(Math.random() * some.length) : 0); } })
      .catch((e) => { if (live) setError(failureText(e, { what: "Couldn't get the scenes.", next: 'Try again, or type your own.' })); });
    return () => { live = false; };
  }, [api, language, loads]);

  const names = scenes && scenes.language === language ? scenes.names : null;
  const scene = names?.length ? names[at % names.length] : undefined;
  // With no scene to show (still loading, none, or none could be read) the field is the way in.
  const writing = typing || (!!names && !scene) || !!error;
  const loading = !names && !error;

  const front = browsing && names?.length ? (
    <View style={{ gap: space.m, width: '100%' }}>
      <Text style={{ ...type.overline, color: c.textSecondary, textAlign: 'center' }}>Pick a scene</Text>
      <Group>
        {names.map((name, i) => <NavRow key={name} first={i === 0} label={name} onPress={() => onStart(name, false)} />)}
      </Group>
    </View>
  ) : writing ? (
    <View style={{ gap: space.l, width: '100%', alignItems: 'center' }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>Your own scene</Text>
      <TextInput
        value={own}
        onChangeText={setOwn}
        onSubmitEditing={() => own.trim() && onStart(own, false)}
        returnKeyType="go"
        placeholder="In English, e.g. returning a shirt that's too small"
        accessibilityLabel="A situation of your own, in English"
        placeholderTextColor={c.textTertiary}
        selectionColor={c.accent}
        keyboardAppearance={dark ? 'dark' : 'light'}
        maxLength={200}
        autoFocus={typing}
        style={{
          ...type.body, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.m, alignSelf: 'stretch',
          borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingVertical: space.s, minHeight: MIN_TAP,
        }}
      />
      {error ? <ErrorNote message={error} onRetry={() => setLoads((n) => n + 1)} /> : null}
      {scene ? (
        <TextButton label="Pick a scene instead" onPress={() => setTyping(false)} />
      ) : null}
      <FromLastTime language={language} earlier={earlier} />
    </View>
  ) : (
    <View style={{ gap: space.m, alignItems: 'center' }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>Your scene</Text>
      <Text selectable maxFontSizeMultiplier={1.4} style={{ ...type.largeTitle, fontSize: 36, color: c.text, textAlign: 'center' }}>{scene}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center', maxWidth: 280 }}>Claude plays the other person using words from your deck, and tells you at the end what to fix.</Text>
      {focus ? <Text style={{ ...type.subhead, color: c.text, textAlign: 'center', maxWidth: 280 }}>{`Practicing: ${focus.title}. Claude works it into the scene and comments on how you used it at the end.`}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xl, marginTop: space.s }}>
        {names && names.length > 1 ? (
          <TextButton label="Browse all" onPress={() => setBrowsing(true)} />
        ) : null}
        <TextButton label="Type your own" onPress={() => setTyping(true)} />
      </View>
      {earlier.length ? <View style={{ alignSelf: 'stretch', paddingTop: space.m }}><FromLastTime language={language} earlier={earlier} /></View> : null}
    </View>
  );

  const footer = browsing && names?.length ? (
    <Button variant="secondary" label="Back to one scene" onPress={() => setBrowsing(false)} />
  ) : writing ? (
    <View style={{ gap: space.s }}>
      <Button label="Start" onPress={() => onStart(own, false)} disabled={!own.trim()} />
      <HandsFreeStart speech={LANGUAGES[language].speech} disabled={!own.trim()} onStart={() => onStart(own, true)} />
    </View>
  ) : (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <Button variant="secondary" label="Another" style={{ flex: 1 }} onPress={() => names && setAt((i) => (i + 1) % names.length)} disabled={!names || names.length < 2} />
        <Button label="Start" style={{ flex: 1 }} onPress={() => scene && onStart(scene, false)} disabled={!scene} />
      </View>
      <HandsFreeStart speech={LANGUAGES[language].speech} disabled={!scene} onStart={() => scene && onStart(scene, true)} />
    </View>
  );

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={onLanguage}
      shown={false}
      onRandomize={() => undefined}
      onShow={() => undefined}
      onMark={() => undefined}
      fill
      footer={footer}
      menu={[(
        <Stack.Toolbar.Menu key="lines" inline title="Their lines">
          <Stack.Toolbar.MenuAction isOn={!heardOnly} onPress={() => onHeardOnly(false)}>Read and heard</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction isOn={heardOnly} onPress={() => onHeardOnly(true)}>Heard only</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      )]}
    >
      <View style={{ flex: 1, gap: space.m }}>
        {onJustTalk && !browsing && !writing ? (
          <View style={{ paddingHorizontal: space.l, gap: space.s }}>
            <JustTalkCard language={language} memory={memory} onStart={onJustTalk} />
            <Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary, paddingHorizontal: space.xs, paddingTop: space.s }}>Or pick a scene</Text>
          </View>
        ) : null}
        {loading ? <View style={{ flex: 1, padding: space.l }}><Loading /></View> : (
          <PracticeCard questionKey={browsing ? 'browse' : writing ? 'own' : scene ?? ''} cardKey={browsing ? 'browse' : writing ? 'own' : scene ?? ''} swipe={false} motion={motion} onMark={() => {}} front={front} />
        )}
      </View>
    </ToolScreen>
  );
}
