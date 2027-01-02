import { useEffect, useRef, useState } from 'react';
import { ScrollView } from 'react-native';
import type { SituationFeedback, SituationFocus } from '../../reader/api';
import { useApp } from '../AppContext';
import { againFrom, canCarryOn, carryOn, NOTHING_SINCE, wholeChat, wholeFeedback } from '../../reader/carryOn';
import type { RegisterLevel } from '../../reader/registerLevel';
import { rehearsalOf, startAgain, startChat, startedBy, startFriendChat, startPictureChat, type Chat, type Partner, type Starter } from '../../reader/situations';
import type { Language } from '../../reader/api';
import { pastOf } from '../../reader/sceneHistory';
import { FRIENDS, memorySent } from '../../reader/justTalk';
import { loadMemory } from '../../reader/justTalkStorage';
import type { PastConversation } from '../../reader/pastConversations';
import { gameOf, GAMES, type ChatPicture, type Game } from '../../reader/picture/games';
import { drillFocus } from '../../reader/picture/drill';
import { withBack, withMarked } from '../../reader/picture/play';
import { pictureAgain } from '../../reader/picture/picture';
import { lastNight, lessonTold, playTold, type LastNight } from '../../reader/picture/tellFriend';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import { savePlay } from '../../reader/playRecordStorage';
import { withTries } from '../../reader/trying';
import { goneBackTo, type Unfinished } from '../../reader/unfinished';
import { prefs, savePrefs } from '../../reader/storage';
import { drillAgain, type DrillAgain } from '../../tools/drillSubjects';
import { Help, Loading, Screen } from '../kit';
import { space, readable } from '../theme';
import type { ToolScreenProps } from './index';
import { NeedsReadAndListen } from './NeedsReadAndListen';
import { keepMissed, newPicture, type MadeHere } from './newPicture';
import { askToDelete } from './deleteConversation';
import { keepConversation, keepPicture, keepWanted } from './keepConversation';
import { MistakesFirst } from './MistakesFirst';
import { useEarlier } from './SituationEarlier';
import { SituationRehearse } from './SituationRehearse';
import { useToolLanguage } from './ToolScreen';
import { PickScene } from './SituationsPickScene';
import { Talk } from './SituationsTalk';
import { useLineMarks } from './useLineMarks';
import { useUnfinished, type Going } from './useUnfinished';

/**
 * Situations (server/reader situations.py): the scenes in a list, the ones done first (SituationsPickScene.tsx), or
 * one of your own, each with a card to start it from; then the conversation is the card, with Hold to talk or a field
 * under it, and How it went is a card with a ring for the lines right. Pick a scene, then talk it through with Claude,
 * who plays the other person from the deck's words, each of their lines spoken by the phone's voice (or
 * by an Azure voice, a setting in Read & Listen's). Finish
 * asks for feedback on each of the owner's lines and words worth adding. The conversation lives here and
 * goes to the server with each turn, and is kept on the phone as it goes (with a copy on the server at the end, ConversationCopies.tsx), to leave and go on with later (useUnfinished.ts), or after
 * feedback partway (src/reader/carryOn.ts); what needed a fix is kept for the Mistakes page and brought back before
 * the next one (SituationEarlier.tsx). Nothing grades a card or writes a note (Add only puts a word in the
 * note queue, for the note editor). `params.past` opens How it went for a conversation kept on the phone, and
 * `params.game` a game's start screen (Today's plan).
 */
export function SituationsTool(props: ToolScreenProps) {
  const { past } = props.params;
  return past ? <PastSituation key={past} id={past} {...props} /> : <Situations {...props} />;
}

/** What a call with the friend is for: telling them about an evening, or using what was just drilled. */
type Calling = { night?: LastNight; focus?: SituationFocus };

/** One of Past conversations (src/reader/pastConversations.ts), opened again. */
function PastSituation({ id, ...props }: ToolScreenProps & { id: string }) {
  const [one, setOne] = useState<PastConversation | null>();
  useEffect(() => {
    let live = true;
    void loadPastConversations().then((all) => { if (live) setOne(all.find((p) => p.id === id) ?? null); });
    return () => { live = false; };
  }, [id]);
  if (one) return <Situations {...props} opened={one} />;
  return (
    <Screen title="How it went" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
        {one === null ? <Help>This conversation isn't on this iPhone anymore. Only the newest ones in each language are kept.</Help> : <Loading />}
      </ScrollView>
    </Screen>
  );
}

function Situations({ tool, repo, readerApi, params, onClose, opened }: ToolScreenProps & { opened?: PastConversation }) {
  const [language, setLanguage] = useToolLanguage(tool);
  const [chat, setChatState] = useState<Chat | null>(opened?.chat ?? null);
  // Each conversation started is a new Talk (its key), so Play it again asks for a first line and starts
  // with nothing left over from the last one; Talk itself asks only when it mounts.
  const [starts, setStarts] = useState(0);
  // The start screen to come back to, with the list of scenes behind it.
  const [reopened, setReopened] = useState<Game>();
  // With a drill's, what it's about (DrillStart.tsx).
  const [drilling, setDrilling] = useState<DrillAgain>();
  // What's about to start, the mistakes to get right showing first (MistakesFirst.tsx): a Just talk call, an evening at
  // the bar (its `picture`), or a scene played again (`scene`), which has no start screen to show them on. `calling`: what
  // the call is for.
  const [soon, setSoon] = useState<{ language: Language; spoken: boolean; picture?: ChatPicture; scene?: Chat; calling?: Calling } | null>(null);
  // Which conversation this is among the ones kept to go on with: none for one opened from Past conversations.
  const [going, setGoing] = useState<Going>();
  const begin = (next: Chat, as: Going = { started: Date.now() }) => { setStarts((n) => n + 1); setReopened(undefined); setDrilling(undefined); setSoon(null); setChatState(next); setGoing(as); };
  // Who says the first line, picked on a start screen and kept for the next one.
  const [starter, setStarterState] = useState<Starter>(prefs().conversationStart);
  const setStarter = (s: Starter) => { setStarterState(s); savePrefs({ conversationStart: s }); };
  const start = (next: Chat) => { setFeedback(null); setBefore(null); begin(startedBy(withTries(next, earlier), starter)); };
  const [heardOnly, setHeardOnly] = useState(false);
  // Talk hands-free (src/reader/handsFree.ts): the microphone opens by itself after each of their lines.
  const [handsFree, setHandsFree] = useState(opened?.handsFree ?? false);
  const [feedback, setFeedback] = useState<SituationFeedback | null>(opened?.feedback ?? null);
  // When it came, which the conversation is kept under.
  const [keptAt, setKeptAt] = useState(opened?.at);
  // It's feedback partway: the conversation isn't over.
  const [partway, setPartway] = useState(false);
  // How it went, for a line of it being tried again: Finish with nothing said comes back to it.
  const [before, setBefore] = useState<{ chat: Chat; feedback: SituationFeedback; at: number | undefined; partway: boolean; going: Going | undefined } | null>(null);
  const showing = chat && feedback ? { chat, feedback, at: keptAt, partway, going } : null;
  useUnfinished({ going, chat, feedback, at: keptAt, partway, handsFree, heardOnly });
  const busy = useRef(false);
  // Opened from a grammar topic's page (Your topics): the scene practices that topic.
  const focus = focusOf(params.focus);
  // Opened from a cram or a theme (Rehearse): its title is the scene and its words are worked in, until another scene is picked.
  const rehearsal = rehearsalOf(params);
  const [other, setOther] = useState(false);
  // The rehearsed cram's register to begin with; changing it here is for this scene only.
  const [sceneRegister, setSceneRegister] = useState<RegisterLevel | undefined>(rehearsal?.register);
  const [partner, setPartner] = useState<Partner>(rehearsal?.partner ?? 'scene');
  const settingsRegister = useApp().reader.settings?.register;
  // What the next conversation brings back: mistakes, some of them shown before it, and a word that was missing.
  const { earlier, reload } = useEarlier(readerApi, chat?.language ?? (rehearsal && !other ? rehearsal.language : language));
  const markLine = useLineMarks({ api: readerApi, language: chat?.language ?? language, feedback, at: keptAt, onChange: setFeedback, onSaved: reload });
  // Just talk: a call with the language's friend, sent what they remember, read fresh for each call.
  const callFriend = async (l: Language, hands: boolean, calling?: Calling) => {
    if (busy.current) return;
    busy.current = true;
    const memory = await loadMemory();
    busy.current = false;
    setHandsFree(hands);
    const call: Chat = { ...startFriendChat(l, memorySent(memory, l), memory.on, calling?.night), ...(calling?.focus ? { focus: calling.focus } : {}) };
    if (!calling) { start(call); return; }
    // They always say the first line of this one, which asks about the evening or leads to what was drilled. Finish with nothing said comes back to how that went.
    setFeedback(null);
    begin(withTries(call, earlier));
    setBefore(showing);
  };
  const toCall = (l: Language, spoken: boolean, calling?: Calling) => {
    if (earlier.shown.length) setSoon({ language: l, spoken, ...(calling ? { calling } : {}) });
    else void callFriend(l, spoken, calling);
  };
  // A game with a picture: the other person says the first line. Only the bar brings mistakes back: the others are about what's in the picture.
  const play = (l: Language, picture: ChatPicture, spoken: boolean) => {
    setHandsFree(spoken);
    setFeedback(null);
    setBefore(null);
    const next = startPictureChat(l, picture);
    begin(picture.game === 'meet' ? withTries(next, earlier) : next);
  };
  const toPlay = (l: Language, picture: ChatPicture, spoken: boolean) => {
    if (picture.game === 'meet' && earlier.shown.length) setSoon({ language: l, spoken, picture });
    else play(l, picture, spoken);
  };
  const playNew = async (l: Language, game: MadeHere) => {
    if (busy.current) return;
    busy.current = true;
    const picture = await newPicture(repo, l, game);
    busy.current = false;
    toPlay(l, picture, handsFree);
  };
  // The picture just described, told again from the start. Finish with nothing said comes back to how it went.
  const describeAgain = () => {
    if (!chat?.picture || chat.picture.game || !feedback || busy.current) return;
    play(chat.language, pictureAgain(chat, chat.picture, feedback), handsFree);
    setBefore(showing);
  };
  // A conversation gone back to, whose friend is sent what they remember as it is now.
  const goOn = async (next: Chat | null, as: (next: Chat) => Going | undefined, then: () => void) => {
    if (!next || busy.current) return;
    busy.current = true;
    const memory = next.friend ? await loadMemory() : null;
    busy.current = false;
    const on = memory ? { ...next, friend: { ...next.friend, memory: memorySent(memory, next.language), remember: memory.on } } : next;
    then();
    setFeedback(null);
    begin(on, as(on));
  };
  // Back to just before a line of How it went's. From feedback partway, it's still the same conversation.
  const tryFrom = (index: number) => goOn(chat && feedback && againFrom(chat, index, feedback, keptAt ?? 0), () => (partway ? going : undefined), () => setBefore(showing));
  // On from where it was, after feedback partway.
  const keepTalking = () => goOn(chat && feedback && keptAt !== undefined ? carryOn(chat, feedback, keptAt) : null, (next) => going && { started: going.started, from: next }, () => setBefore(null));
  // One left before, from Situations' list.
  const goBackTo = (one: Unfinished) => goOn(goneBackTo(one, Date.now()), (next) => ({ started: one.started, from: next }), () => { setBefore(null); setHandsFree(one.handsFree); setHeardOnly(one.heardOnly); });

  if (!readerApi) {
    return (
      <Screen title={tool.title} largeTitle={false}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <NeedsReadAndListen name={tool.title} body={tool.summary} />
        </ScrollView>
      </Screen>
    );
  }
  if (soon) {
    const { picture, scene, spoken, calling } = soon;
    const { name } = FRIENDS[soon.language];
    return (
      <MistakesFirst
        tool={tool}
        repo={repo}
        readerApi={readerApi}
        language={soon.language}
        onLanguage={(l) => { setSoon(null); setReopened(undefined); setChatState(null); setFeedback(null); setLanguage(l); }}
        earlier={earlier}
        tonight={!!picture}
        go={picture ? 'Go in' : scene ? 'Start' : spoken ? `Call ${name}` : `Talk with ${name}`}
        onGo={() => { if (picture) play(soon.language, picture, spoken); else if (scene) start(scene); else void callFriend(soon.language, spoken, calling); }}
        onBack={() => { setSoon(null); if (picture && !chat) setReopened('meet'); }}
      />
    );
  }
  if (!chat && rehearsal && !other) {
    return (
      <SituationRehearse
        title={tool.title}
        rehearsal={rehearsal}
        register={sceneRegister}
        settingsRegister={settingsRegister}
        onRegister={setSceneRegister}
        partner={partner}
        onPartner={setPartner}
        starter={starter}
        onStarter={setStarter}
        onStart={(hands) => { setHandsFree(hands); start(startChat(rehearsal.language, rehearsal.scene, focus, rehearsal.words, sceneRegister, partner, rehearsal.prepared)); }}
        earlier={earlier}
        onPickOther={() => setOther(true)}
      />
    );
  }
  if (!chat) {
    return (
      <PickScene
        tool={tool}
        repo={repo}
        api={readerApi}
        language={language}
        onLanguage={setLanguage}
        heardOnly={heardOnly}
        onHeardOnly={setHeardOnly}
        focus={focus}
        starter={starter}
        onStarter={setStarter}
        onStart={(scene, hands, past) => { setHandsFree(hands); start(past ? startAgain(past, { focus }) : startChat(language, scene, focus)); }}
        earlier={earlier}
        onJustTalk={focus ? undefined : (hands) => toCall(language, hands)}
        first={focus ? undefined : GAMES.find((g) => g === params.game)}
        reopened={focus ? undefined : reopened}
        drillAgain={drilling}
        onPicture={focus ? undefined : (picture, spoken) => toPlay(language, picture, spoken)}
        onUnfinished={focus ? undefined : (one) => void goBackTo(one)}
      />
    );
  }
  // How a conversation went is kept, in place of how it was partway.
  const keep = (said: Chat, all: SituationFeedback, at: number) => {
    void keepConversation(said, all, handsFree, at).then(reload);
    // When a role-play is worth doing again is counted once its feedback is here: going over it can only change how much help it took.
    if (said.picture?.game === 'play') void savePlay(wholeChat(said), said.picture, all, at, said.soFar?.at).catch(() => undefined);
  };
  // An evening at the bar or a lesson that has just been, to call the friend about: not one opened from Past conversations.
  const toTell = opened && keptAt === opened.at ? undefined : chat.picture?.game === 'meet' ? lastNight(chat, chat.picture) : chat.picture?.game === 'lesson' ? lessonTold(chat, chat.picture) : chat.picture?.game === 'play' ? playTold(chat, chat.picture) : undefined;
  const drilled = chat.picture?.game === 'drill' ? chat.picture : null;
  // Its start screen, where its sentences are written: the same uses, or only the ones that needed help.
  const drillMore = (d: DrillAgain) => { setLanguage(chat.language); setChatState(null); setFeedback(null); setGoing(undefined); setDrilling(d); setReopened('drill'); };
  return (
    <Talk
      key={starts}
      api={readerApi}
      repo={repo}
      chat={chat}
      onChat={setChatState}
      // A picture's start screen asks for the two together: heard before it's read, and answered out loud.
      heardOnly={chat.picture ? handsFree : heardOnly}
      handsFree={handsFree}
      feedback={feedback}
      partway={partway}
      // The feedback kept and settled corrections: the next conversation brings back what's left.
      onFeedback={(got, said, goesOn) => {
        const at = Date.now(), all = wholeFeedback(said, got);
        setFeedback(all);
        setKeptAt(at);
        setPartway(goesOn);
        setBefore(null);
        keep(said, all, at);
        if (!goesOn) keepMissed(wholeChat(said), all);
      }}
      // Back from a role-play: the feedback is kept with the conversation, which goes on with what there is to go over.
      onBack={(got, said) => {
        const at = Date.now(), all = wholeFeedback(said, got);
        setBefore(null);
        keep(said, all, at);
        const next: Chat = { ...carryOn(said, all, at), done: false, ...(said.picture?.game === 'play' ? { picture: withBack(said.picture, said, got) } : {}) };
        setChatState(next);
        return next;
      }}
      at={keptAt}
      onGoal={(goal) => {
        if (chat.picture?.game !== 'play' || !feedback || keptAt === undefined) return;
        const picture = withMarked(chat, chat.picture, goal);
        setChatState({ ...chat, picture });
        void keepPicture(keptAt, picture);
        void savePlay(wholeChat(chat), picture, feedback, keptAt, keptAt).catch(() => undefined);
      }}
      onCarryOn={() => void keepTalking()}
      onOver={() => { setPartway(false); if (feedback) keepMissed(wholeChat(chat), feedback); }}
      onWanted={(word) => { if (keptAt !== undefined) void keepWanted(keptAt, word).then(reload); }}
      onMarkLine={markLine}
      onTryAgain={(index) => void tryFrom(index)}
      onSamePicture={describeAgain}
      onDrill={(uses) => { if (drilled) drillMore(drillAgain(drilled, uses)); }}
      onTell={toTell || drilled ? () => toCall(chat.language, handsFree, drilled ? { focus: drillFocus(drilled) } : { night: toTell }) : undefined}
      onAgain={() => {
        const game = chat.picture && gameOf(chat.picture);
        // Where to go next is asked for on the start screen.
        if (game === 'play') { setLanguage(chat.language); setChatState(null); setFeedback(null); setGoing(undefined); setReopened('play'); return; }
        if (drilled) { drillMore(drillAgain(drilled)); return; }
        if (game && game !== 'drill') { void playNew(chat.language, game); return; }
        if (chat.friend) { toCall(chat.language, handsFree, chat.focus && { focus: chat.focus }); return; }
        // A scene is played again with the same person and one thing different; a rehearsal with the person it's for has no part to keep.
        const past = feedback && chat.partner !== 'tutor' ? pastOf(wholeChat(chat), feedback, Date.now()) : null;
        const next = past ? startAgain(past, chat) : startChat(chat.language, chat.scene, chat.focus, chat.words, chat.register, chat.partner, chat.prepared);
        if (earlier.shown.length) setSoon({ language: chat.language, spoken: handsFree, scene: next });
        else start(next);
      }}
      onNothing={(goesOn) => {
        // Carried on with nothing said since: the feedback is what it was.
        if (chat.soFar) {
          const whole = wholeChat(chat), all = wholeFeedback(chat, NOTHING_SINCE);
          setFeedback(all);
          setKeptAt(chat.soFar.at);
          setPartway(goesOn && canCarryOn(whole));
          begin(whole, going);
          if (!goesOn) keepMissed(whole, all);
          return;
        }
        if (!before) { onClose(); return; }
        setFeedback(before.feedback);
        setKeptAt(before.at);
        setPartway(before.partway);
        setBefore(null);
        begin(before.chat, before.going);
      }}
      onDelete={opened && keptAt === opened.at && feedback ? () => void askToDelete({ ...opened, feedback }, onClose) : undefined}
      onDone={onClose}
    />
  );
}

/** The topic a scene practices, from the route's `focus` parameter; undefined when absent or unreadable. */
function focusOf(raw: string | undefined): SituationFocus | undefined {
  try {
    const v = raw ? (JSON.parse(raw) as Partial<SituationFocus>) : undefined;
    return v && typeof v.title === 'string' && v.title ? { title: v.title, lead: typeof v.lead === 'string' ? v.lead : '' } : undefined;
  } catch {
    return undefined;
  }
}
