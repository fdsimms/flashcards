import { router, Stack, useFocusEffect, usePreventRemove } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { View, useColorScheme } from 'react-native';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import { failureText } from '../../core/failure';
import { ghostWords } from '../../core/ghost';
import type { Language, SituationFocus } from '../../reader/api';
import type { Memory } from '../../reader/justTalk';
import { loadMemory } from '../../reader/justTalkStorage';
import { LANGUAGES } from '../../reader/languages';
import { conversationsIn, type PastConversation } from '../../reader/pastConversations';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import { pastScene, sceneSections, type PastScene, type SceneChoice } from '../../reader/sceneHistory';
import { loadSceneHistory } from '../../reader/sceneHistoryStorage';
import { FRIEND_GAMES, GAMES, gamesIn, type ChatPicture, type Game } from '../../reader/picture/games';
import type { Starter } from '../../reader/situations';
import type { Unfinished } from '../../reader/unfinished';
import type { DrillAgain } from '../../tools/drillSubjects';
import { Form } from '../Ghost';
import { ErrorNote, Group, NavRow, Section, Text, TextInput } from '../kit';
import type { CardMotion } from '../SwipeCard';
import { footerGap, hairline, MIN_TAP, radius, smooth, space, type, usePaper, useTheme } from '../theme';
import type { ToolScreenProps } from './index';
import { BarRow } from './BarStart';
import { DRILL_WRITING, DrillRow, useDrillStart } from './DrillStart';
import { HandsFreeStart } from './HandsFreeBar';
import { JustTalkCard } from './JustTalkCard';
import { PictureRow, PictureStart, PictureStartButtons } from './PictureStart';
import { newPlay, PLAY_WRITING, PlayRow, PlayStart } from './PlayStart';
import { FootButton, PracticeCard } from './PracticeCard';
import { RegularStart, useThereAgain } from './RegularStart';
import { FromLastTime, type Earlier } from './SituationEarlier';
import { StarterChoice } from './SituationOpening';
import { SituationScenes } from './SituationScenes';
import { SituationStart } from './SituationStart';
import type { Api } from './SituationsTalk';
import { StallTiles } from './StallStart';
import { TonePairsRow } from './TonePairsRow';
import { TutorRow } from './TutorStart';
import { ToolScreen } from './ToolScreen';
import { UnfinishedRows } from './UnfinishedRows';

/** As many of each kind as a language's list usually has. */
const SAMPLE_SCENES: SceneChoice[] = [22, 16, 27, 19, 24, 14, 20].flatMap((n) => [{ name: ghostWords(n), trip: true }, { name: ghostWords(n + 14), trip: false }]);

/** What's open over the list: a scene's start screen (`fresh`: with someone new, though it's been done), the field for one of your own, or the start screen of a game with a picture. */
type Open = { scene: string; fresh?: boolean } | 'own' | Game | null;

/**
 * Where a Situation is picked: Just talk on top, then the ones left partway, the ones with a picture, a lesson, the bar and the stalls, then the scenes (SituationScenes.tsx). A tap
 * opens the start screen over the list, and Back returns to the list.
 */
export function PickScene({ tool, repo, api, language, onLanguage, heardOnly, onHeardOnly, focus, earlier, starter, onStarter, onStart, onJustTalk, first, reopened, drillAgain, onPicture, onUnfinished }: {
  tool: ToolScreenProps['tool'];
  repo: ToolScreenProps['repo'];
  api: Api;
  language: Language;
  onLanguage: (l: Language) => void;
  heardOnly: boolean;
  onHeardOnly: (on: boolean) => void;
  focus?: SituationFocus;
  /** The mistakes the conversation brings back. */
  earlier: Earlier;
  /** Who says the first line. */
  starter: Starter;
  onStarter: (starter: Starter) => void;
  /** `past`: the scene is done again with the person it was done with then. `handsFree`: Talk hands-free was tapped rather than Start. */
  onStart: (scene: string, handsFree: boolean, past?: PastScene) => void;
  /** Just talk, above the scenes (JustTalkCard); left out when the scenes practice a grammar topic. */
  onJustTalk?: (handsFree: boolean) => void;
  /** The game whose start screen is open to begin with, from Today's plan: Back leaves it for Today rather than the list. */
  first?: Game;
  /** The game whose start screen is open to begin with, having come back to it: Back closes it to the list, as always. */
  reopened?: Game;
  /** And with a drill, what it's about: the same one again, or the part of it that needed help. */
  drillAgain?: DrillAgain;
  /** The games with a picture, over the list (PictureStart.tsx); left out where Just talk is. `spoken`: their lines are heard before they're read, and answered out loud. */
  onPicture?: (picture: ChatPicture, spoken: boolean) => void;
  /** Goes on with a conversation left partway, over everything there is to start (UnfinishedRows.tsx); left out where Just talk is. */
  onUnfinished?: (one: Unfinished) => void;
}) {
  const c = usePaper();
  const table = useTheme();
  const dark = useColorScheme() === 'dark';
  const [own, setOwn] = useState('');
  const [place, setPlace] = useState('');
  const [open, setOpen] = useState<Open>(first ?? reopened ?? null);
  const [listed, setListed] = useState(!first);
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
  // A drill's has two: which uses of a word comes after what to drill.
  const drill = useDrillStart({ api, language, open: open === 'drill', again: drillAgain });
  usePreventRemove(open !== null && (listed || !!drill.subject), () => { if (!drill.back()) setOpen(null); });

  const { again, meetNew } = useThereAgain(open === 'meet', language, dayStartsAtHour);
  const speech = LANGUAGES[language].speech;
  const now = new Date();
  const list = scenes && scenes.language === language ? scenes.list : null;
  const scene = typeof open === 'object' ? open : null;
  const game = GAMES.find((g) => g === open);
  const done = scene ? pastScene(history ?? [], language, scene.scene) : undefined;
  const past = scene?.fresh ? undefined : done;
  const choose = (l: Language) => { setOpen(null); setListed(true); onLanguage(l); };
  const start = (handsFree: boolean) => {
    if (open === 'own') { if (own.trim()) onStart(own, handsFree); } else if (scene) onStart(scene.scene, handsFree, past);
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
  ) : game === 'meet' && again !== null ? <RegularStart regular={again} now={now} dayStartsAtHour={dayStartsAtHour} /> : game === 'play' ? <PlayStart language={language} place={place} onPlace={setPlace} scenes={list} now={now} dayStartsAtHour={dayStartsAtHour} /> : game === 'drill' ? drill.front : game ? <PictureStart repo={repo} game={game} language={language} onDrill={() => setOpen('drill')} /> : scene ? (
    <SituationStart scene={scene.scene} past={past} focus={focus} language={language} earlier={earlier} now={now} dayStartsAtHour={dayStartsAtHour} onFresh={() => setOpen({ scene: scene.scene, fresh: true })} />
  ) : null;
  const card = typeof open === 'string' ? `${open}${game === 'meet' && again !== null ? ' again' : game === 'drill' && drill.subject ? ` ${drill.subject.word}` : ''}` : scene ? `${scene.scene}${past ? ' again' : ''}` : '';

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
      footer={game === 'drill' && !drill.subject ? false : game && onPicture ? <PictureStartButtons repo={repo} game={game} language={language} again={game === 'meet' ? again ?? undefined : undefined} onSomeoneNew={meetNew} {...(game === 'play' ? { make: { picture: () => newPlay(api, language, place), ...PLAY_WRITING }, disabled: !place.trim() } : game === 'drill' ? { make: { picture: drill.make, ...DRILL_WRITING }, disabled: !drill.ready } : {})} onStart={onPicture} /> : open !== null ? (
        <View style={{ gap: footerGap(table) }}>
          <StarterChoice starter={starter} onStarter={onStarter} />
          <FootButton label="Start" onPress={() => start(false)} disabled={cannot} />
          <HandsFreeStart speech={speech} disabled={cannot} onStart={() => start(true)} />
        </View>
      ) : false}
      top={onJustTalk ? <JustTalkCard language={language} memory={memory} starter={starter} onStarter={onStarter} onStart={onJustTalk} /> : undefined}
      // Before a picture the two buttons ask this instead.
      menu={game ? undefined : [(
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
          {onUnfinished ? <UnfinishedRows language={language} now={now} dayStartsAtHour={dayStartsAtHour} onOpen={onUnfinished} /> : null}
          {onPicture ? <Section title="With a picture">{FRIEND_GAMES.map((g) => <PictureRow key={g} game={g} language={language} onPress={() => setOpen(g)} />)}<TonePairsRow language={language} /></Section> : null}
          {onPicture && gamesIn(language).includes('lesson') ? <Section title="With a tutor"><TutorRow onPress={() => setOpen('lesson')} /><PlayRow onPress={() => setOpen('play')} /><DrillRow onPress={() => setOpen('drill')} /></Section> : null}
          {onPicture ? <Section title="At the bar"><BarRow language={language} onPress={() => setOpen('meet')} /></Section> : null}
          {onPicture ? <Section title="At a stall"><StallTiles onPick={setOpen} /></Section> : null}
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
