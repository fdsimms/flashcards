import { router, Stack, useFocusEffect, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View, useColorScheme } from 'react-native';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import { failureText } from '../../core/failure';
import { ghostWords } from '../../core/ghost';
import type { Correction, Language, SituationFocus } from '../../reader/api';
import type { Memory } from '../../reader/justTalk';
import { loadMemory } from '../../reader/justTalkStorage';
import { LANGUAGES } from '../../reader/languages';
import { conversationsIn, type PastConversation } from '../../reader/pastConversations';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import { pastScene, sceneSections, type PastScene, type SceneChoice } from '../../reader/sceneHistory';
import { loadSceneHistory } from '../../reader/sceneHistoryStorage';
import type { Starter } from '../../reader/situations';
import { Form } from '../Ghost';
import { ErrorNote, Group, NavRow, Text, TextInput } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { footerGap, hairline, MIN_TAP, radius, smooth, space, type, usePaper, useTheme } from '../theme';
import type { ToolScreenProps } from './index';
import { HandsFreeStart } from './HandsFreeBar';
import { JustTalkCard } from './JustTalkCard';
import { FootButton, PracticeCard } from './PracticeCard';
import { FromLastTime } from './SituationEarlier';
import { StarterChoice } from './SituationOpening';
import { SituationScenes } from './SituationScenes';
import { SituationStart } from './SituationStart';
import type { Api } from './SituationsTalk';
import { ToolScreen } from './ToolScreen';

/** As many of each kind as a language's list usually has. */
const SAMPLE_SCENES: SceneChoice[] = [22, 16, 27, 19, 24, 14, 20].flatMap((n, i) => [{ name: ghostWords(n), trip: true }, { name: ghostWords(n + 8 + i), trip: false }]);

/** What's open over the list: a scene's start screen (`fresh`: with someone new, though it's been done), or the field for one of your own. */
type Open = { scene: string; fresh?: boolean } | 'own' | null;

/**
 * Where a Situation is picked: Just talk on top, then the scenes (SituationScenes.tsx). A tap opens the scene's
 * start screen over the list, and Back returns to the list.
 */
export function PickScene({ tool, repo, api, language, onLanguage, heardOnly, onHeardOnly, focus, earlier, starter, onStarter, onStart, onJustTalk }: {
  tool: ToolScreenProps['tool'];
  repo: ToolScreenProps['repo'];
  api: Api;
  language: Language;
  onLanguage: (l: Language) => void;
  heardOnly: boolean;
  onHeardOnly: (on: boolean) => void;
  focus?: SituationFocus;
  /** What was corrected last time, which the conversation brings back. */
  earlier: readonly Correction[];
  /** Who says the first line. */
  starter: Starter;
  onStarter: (starter: Starter) => void;
  /** `past`: the scene is done again with the person it was done with then. `handsFree`: Talk hands-free was tapped rather than Start. */
  onStart: (scene: string, handsFree: boolean, past?: PastScene) => void;
  /** Just talk, above the scenes (JustTalkCard); left out when the scenes practice a grammar topic. */
  onJustTalk?: (handsFree: boolean) => void;
}) {
  const c = usePaper();
  const table = useTheme();
  const dark = useColorScheme() === 'dark';
  const [own, setOwn] = useState('');
  const [open, setOpen] = useState<Open>(null);
  const [scenes, setScenes] = useState<{ language: Language; list: SceneChoice[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const motion = useRef<CardMotion | null>(null);
  const [memory, setMemory] = useState<Memory | null>(null);
  const [history, setHistory] = useState<PastScene[] | null>(null);
  const [talks, setTalks] = useState<PastConversation[]>([]);
  const [dayStartsAtHour, setHour] = useState(DAY_STARTS_AT_HOUR);
  useEffect(() => { repo.collectionSettings().then((s) => setHour(s.dayStartsAtHour), () => undefined); }, [repo]);
  // Read again whenever Situations comes back into view, so what was forgotten or kept since shows.
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadMemory().then((m) => { if (live) setMemory(m); });
    void loadSceneHistory().then((h) => { if (live) setHistory(h); });
    void loadPastConversations().then((p) => { if (live) setTalks(p); });
    return () => { live = false; };
  }, []));
  useEffect(() => {
    let live = true;
    setError(null);
    api.situationScenes(language)
      .then((list) => { if (live) setScenes({ language, list }); })
      .catch((e) => { if (live) setError(failureText(e, { what: "Couldn't get the scenes.", next: 'Try again, or type your own.' })); });
    return () => { live = false; };
  }, [api, language, loads]);
  // A start screen isn't a screen of its own, so Back would leave Situations: it closes to the list instead.
  usePreventRemove(open !== null, () => setOpen(null));

  const speech = LANGUAGES[language].speech;
  const now = new Date();
  const list = scenes && scenes.language === language ? scenes.list : null;
  const done = open && open !== 'own' ? pastScene(history ?? [], language, open.scene) : undefined;
  const past = open && open !== 'own' && !open.fresh ? done : undefined;
  const choose = (l: Language) => { setOpen(null); onLanguage(l); };
  const start = (handsFree: boolean) => {
    if (open === 'own') { if (own.trim()) onStart(own, handsFree); } else if (open) onStart(open.scene, handsFree, past);
  };
  const cannot = open === 'own' && !own.trim();

  const front = open === 'own' ? (
    <View style={{ gap: space.l, width: '100%', alignItems: 'center' }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>Your own scene</Text>
      <TextInput
        value={own}
        onChangeText={setOwn}
        onSubmitEditing={() => start(false)}
        returnKeyType="go"
        placeholder="In English, e.g. returning a shirt that's too small"
        accessibilityLabel="A situation of your own, in English"
        placeholderTextColor={c.textTertiary}
        selectionColor={c.accent}
        keyboardAppearance={dark ? 'dark' : 'light'}
        maxLength={200}
        autoFocus
        style={{
          ...type.body, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.m, alignSelf: 'stretch',
          borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingVertical: space.s, minHeight: MIN_TAP,
        }}
      />
      <FromLastTime language={language} earlier={earlier} />
    </View>
  ) : open ? (
    <SituationStart scene={open.scene} past={past} focus={focus} language={language} earlier={earlier} now={now} dayStartsAtHour={dayStartsAtHour} onFresh={() => setOpen({ scene: open.scene, fresh: true })} />
  ) : null;
  const card = open === 'own' ? 'own' : open ? `${open.scene}${past ? ' again' : ''}` : '';

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={choose}
      shown={false}
      onRandomize={() => undefined}
      onShow={() => undefined}
      onMark={() => undefined}
      fill={open !== null}
      footer={open !== null ? (
        <View style={{ gap: footerGap(table) }}>
          <StarterChoice starter={starter} onStarter={onStarter} />
          <FootButton label="Start" onPress={() => start(false)} disabled={cannot} />
          <HandsFreeStart speech={speech} disabled={cannot} onStart={() => start(true)} />
        </View>
      ) : false}
      top={onJustTalk ? <JustTalkCard language={language} memory={memory} starter={starter} onStarter={onStarter} onStart={onJustTalk} /> : undefined}
      menu={[(
        <Stack.Toolbar.Menu key="lines" inline title="Their lines">
          <Stack.Toolbar.MenuAction isOn={!heardOnly} onPress={() => onHeardOnly(false)}>Read and heard</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction isOn={heardOnly} onPress={() => onHeardOnly(true)}>Heard only</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      )]}
    >
      {open !== null ? (
        <PracticeCard questionKey={card} cardKey={card} swipe={false} motion={motion} onMark={() => {}} front={front} />
      ) : (
        <>
          {!focus && conversationsIn(talks, language).length ? (
            <Group><NavRow first label="Past conversations" onPress={() => router.push({ pathname: '/past-conversations', params: { language } })} /></Group>
          ) : null}
          {error ? <ErrorNote message={error} onRetry={() => setLoads((n) => n + 1)} /> : null}
          <Form loading={!history || !(list || error)} gap={space.l}>
            <SituationScenes sections={sceneSections(list ?? (error ? [] : SAMPLE_SCENES), history ?? [], language)} focus={focus} now={now} dayStartsAtHour={dayStartsAtHour} onPick={(scene) => setOpen({ scene })} onOwn={() => setOpen('own')} />
          </Form>
        </>
      )}
    </ToolScreen>
  );
}
