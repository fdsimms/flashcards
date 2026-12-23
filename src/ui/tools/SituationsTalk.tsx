import { useAudioPlayer } from 'expo-audio';
import { Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, ScrollView, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { failureText } from '../../core/failure';
import type { SituationFeedback, SituationTurn } from '../../reader/api';
import { readFont, scaledFontSize } from '../../reader/fonts';
import { useReadingFont } from '../reader/useReadingFont';
import { LANGUAGES } from '../../reader/languages';
import { useSpeakingTime } from '../useSpeakingTime';
import { canFinish, canSend, conversationOf, withMine, withoutMine, withTheirs, type Chat } from '../../reader/situations';
import { outcomesOf } from '../../reader/corrections';
import { onlyHesitation } from '../../reader/hesitation';
import { keepTrying, TRYING_AGAIN } from '../../reader/keepTrying';
import { isSlow, NORMAL_RATE, SLOW_RATE } from '../../reader/playbackRate';
import { speedFor } from '../../reader/prefs';
import { loadParticle } from '../speakerPref';
import { prefs } from '../../reader/storage';
import { haptic } from '../haptics';
import { Button, ErrorNote, Help, Icon, Screen, Tappable, Text, TextInput } from '../kit';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { useTrackedPlayer } from '../useSoundingButton';
import { startIdleSession } from '../listeningAudio';
import { useOutputWake } from '../useOutputWake';
import { useHeaderInset } from '../useHeaderInset';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { keyboardPadding } from '../useKeyboardInset';
import type { ToolScreenProps } from './index';
import { MyLine, SituationResult, TheirLine } from './SituationParts';
import { MakingBody } from '../MakingCard';
import { WorkingLine } from '../WorkingMark';
import { HoldToTalk, ListeningNote } from '../SpeakButton';
import { usePhoneSpeech } from '../usePhoneSpeech';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { useWordInDeck } from '../useWordInDeck';
import { HowEarlierWent } from './SituationEarlier';
import { markCaseMistakes } from '../caseMistakes';
import { CardSurface } from '../SwipeCard';
import { MissingKeyboardNote } from '../useMissingKeyboard';
import { HandsFreeBar } from './HandsFreeBar';
import { useHandsFree } from './useHandsFree';
import { useSituationTakes } from './useSituationTakes';
import { useCorrectedVoice } from './useCorrectedVoice';
import { SituationLesson } from './SituationLesson';
import { missedLines } from '../../core/cramMissed';
import { recordPlanItem } from '../../tools/planStorage';
import { forget, withRemembered } from '../../reader/justTalk';
import { loadMemory, saveMemory } from '../../reader/justTalkStorage';
import { JustTalkRemember } from './JustTalkRemember';

export type Api = NonNullable<ToolScreenProps['readerApi']>;

export function Talk({ api, repo, chat, onChat, heardOnly, handsFree, feedback, onFeedback, onAgain, onDone }: {
  api: Api;
  repo: ToolScreenProps['repo'];
  chat: Chat;
  onChat: (chat: Chat) => void;
  heardOnly: boolean;
  handsFree: boolean;
  feedback: SituationFeedback | null;
  /** `whole` is the conversation it's about, with a line that was still being said when Finish was tapped. */
  onFeedback: (f: SituationFeedback, whole: Chat) => void;
  onAgain: () => void;
  onDone: () => void;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const info = LANGUAGES[chat.language];
  const { textSize } = prefs();
  const readingFont = useReadingFont(chat.language);
  const fontSize = scaledFontSize(info.fontSize, textSize);
  const look = { fontSize, lineHeight: fontSize * info.lineHeight, fontFamily: readFont(chat.language, readingFont).fontFamily };
  const [draft, setDraft] = useState('');
  // Hold to talk (Answer by speaking): what's heard fills the box, and letting go sends it once listening has ended.
  const [typingMode, setTypingMode] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const sendWhenHeard = useRef(false);
  // What was said is kept until How it went, to play back beside a corrected line (useSituationTakes).
  const takes = useSituationTakes();
  const heardNow = useRef('');
  const spoken = useSpokenAnswer(info.speech, {
    continuous: true,
    onBeforeListen: () => { player.pause(); phone.stop(); setDraft(''); heardNow.current = ''; },
    onHeard: (heard) => { setDraft(heard); heardNow.current = heard; },
    keepTake: true,
    onTake: (uri) => takes.heard(uri, heardNow.current),
  });
  const holding = spoken.available && !typingMode;
  const [waiting, setWaiting] = useState(false);
  const [finishing, setFinishing] = useState(false);
  // The server isn't answering, and the request is being made again (keepTrying).
  const [retrying, setRetrying] = useState(false);
  // Talk hands-free: their line plays, the microphone opens, and the owner's line is sent once they've been quiet a while.
  const hands = useHandsFree({
    on: handsFree && !feedback && !chat.done && !finishing,
    speech: info.speech,
    sendAfter: prefs().handsFreeSend,
    onSend: (line) => sendText(line),
    onFix: (line) => setDraft(line),
    onTake: takes.heard,
  });
  // What went wrong, and what Try again does: none when the owner's line went back in the box to send again.
  const [problem, setProblem] = useState<{ message: string; retry?: () => void } | null>(null);
  const [added, setAdded] = useState<Record<string, 'adding' | 'added' | 'failed'>>({});
  const [deck, setDeck] = useState<string | null | undefined>(undefined);
  // Just talk: what the friend took from this call, kept as the feedback arrives; one forgotten here leaves the list.
  const [remembered, setRemembered] = useState<string[]>([]);
  // Counts requests: an answer that comes back after the screen moved on (Finish, Again, Back) is dropped.
  const asking = useRef(0);
  const saying = useRef(0);
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  const wake = useOutputWake();
  const phone = usePhoneSpeech(repo);
  const correctedVoice = useCorrectedVoice({ repo, readerApi: api, language: chat.language });
  const wordInDeck = useWordInDeck(repo);
  useEffect(() => () => { asking.current++; saying.current++; phone.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The conversation's time, for the weekly review's speaking time: until its feedback shows.
  useSpeakingTime(api, chat.language, !feedback);
  // Their line, aloud: Azure's recording when one was made (the setting is on), else the phone's voice
  // (also when Azure failed, so the button always plays). A slow line asks the server for a slow
  // recording, and falls back to stretching the normal one if there isn't one.
  const say = async (line: SituationTurn) => {
    const mine = ++saying.current;
    player.pause();
    phone.stop();
    const slow = isSlow(speedFor(prefs(), chat.language));
    if (!line.audio) { phone.sayLine(line.line, info.speech, slow); return; }
    let key = line.audio;
    let stretch = NORMAL_RATE;
    if (slow) {
      try {
        const got = await api.situationSlow(chat.language, (line.roles ?? chat.roles)?.gender ?? 'male', line.line);
        if (got.audio) key = got.audio; else stretch = SLOW_RATE;
      } catch {
        stretch = SLOW_RATE;
      }
      if (saying.current !== mine) return;
    }
    // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
    await wake();
    if (saying.current !== mine) return;
    await startIdleSession();
    if (saying.current !== mine) return;
    player.replace(api.situationAudio(key));
    player.setPlaybackRate(stretch, 'high');
    player.play();
  };
  const { scrollProps, bottomPadding: keyboard } = useKeyboardScroll();
  const insets = useSafeAreaInsets();
  // The cards sit in a fixed layout, which the native header would otherwise cover (see useHeaderInset).
  const header = useHeaderInset();
  // scrollToEnd on content shorter than the view scrolls past the top inset, leaving the first line
  // under the header, so it's only called once the conversation overflows.
  const sizes = useRef({ view: 0, content: 0 });

  // For keepTrying: a request goes on being made while this is still the one wanted, and the screen says so.
  const trying = (mine: number) => ({ wanted: () => asking.current === mine, onWait: () => setRetrying(true) });
  const turn = async (from: Chat) => {
    const mine = ++asking.current;
    setWaiting(true);
    setProblem(null);
    try {
      const said = conversationOf(from, await loadParticle());
      const got = await keepTrying(() => api.situationTurn(said, prefs().situationsAzure), trying(mine));
      if (asking.current !== mine) return;
      onChat(withTheirs(from, got));
      void say(got);
      hands.replied();
      setTimeout(() => { if (sizes.current.content > sizes.current.view) scrollProps.ref.current?.scrollToEnd({ animated: true }); }, 50);
    } catch (e) {
      if (asking.current !== mine) return;
      // A line of the owner's whose reply failed goes back in the box, so nothing typed is lost.
      const back = withoutMine(from);
      if (back) {
        onChat(back.chat);
        setDraft(back.text);
        takes.back(back.chat.lines.length);
        setProblem({ message: failureText(e, { what: "Couldn't get the next line.", next: 'Your line is back in the box: send it again.' }) });
        hands.failed();
      } else {
        hands.pause();
        setProblem({ message: failureText(e, { what: "Couldn't start the conversation.", next: 'Try again.' }), retry: () => void turn(from) });
      }
    } finally {
      if (asking.current === mine) { setWaiting(false); setRetrying(false); }
    }
  };
  // The first line is theirs.
  useEffect(() => { if (!chat.lines.length && !feedback) void turn(chat); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Once a hold is let go and listening has ended, what was heard is sent (or nothing, if nothing was).
  useEffect(() => {
    if (spoken.listening || !sendWhenHeard.current) return;
    sendWhenHeard.current = false;
    sendText(draftRef.current);
  }, [spoken.listening]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = () => { sendText(draft); };
  // Whether it was sent: hands-free puts a line that wasn't in the box to fix.
  const sendText = (text: string): boolean => {
    if (!canSend(chat, text) || waiting) return false;
    haptic.tap();
    const next = withMine(chat, text);
    takes.sent(chat.lines.length, text);
    setDraft('');
    hands.sent();
    onChat(next);
    void turn(next);
    return true;
  };
  const finish = async () => {
    // Hands-free, a line said just before Finish is still waiting out its quiet: it counts as said.
    const unsent = handsFree && !onlyHesitation(hands.state.line) && canSend(chat, hands.state.line) ? hands.state.line : null;
    const whole = unsent ? withMine(chat, unsent) : chat;
    if (!canFinish(whole)) { onDone(); return; }
    const mine = ++asking.current;
    player.pause();
    phone.stop();
    Keyboard.dismiss();
    setWaiting(true);
    setFinishing(true);
    setRetrying(false);
    setProblem(null);
    try {
      const [got, settings] = await Promise.all([loadParticle().then((particle) => keepTrying(() => api.situationFeedback(conversationOf(whole, particle)), trying(mine))), keepTrying(() => api.settings(), trying(mine)).catch(() => null)]);
      if (asking.current !== mine) return;
      setDeck(settings?.decks?.[chat.language] ?? null);
      if (chat.friend?.remember && got.remember?.length) void remember(got.remember);
      markCaseMistakes(chat.language, got.lines.map((l) => l.mistake));
      if (unsent) { takes.sent(chat.lines.length, unsent); onChat(whole); }
      takes.keepOnly(got.lines.filter((l) => l.verdict !== 'right').map((l) => l.index));
      onFeedback(got, whole);
      // Today's plan's Speak item (src/tools/plan.ts).
      recordPlanItem('speak', chat.language);
    } catch (e) {
      if (asking.current === mine) setProblem({ message: failureText(e, { what: "Couldn't get feedback on your lines.", next: 'Try again.' }), retry: () => void finish() });
    } finally {
      if (asking.current === mine) { setWaiting(false); setFinishing(false); setRetrying(false); }
    }
  };
  // The status line and any error sit below the lines: bring them into view so a tap on Finish visibly does something.
  useEffect(() => {
    if (waiting || problem) setTimeout(() => scrollProps.ref.current?.scrollToEnd({ animated: true }), 50);
  }, [waiting, problem]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kept as soon as it arrives, so leaving How it went keeps it; a failed save says so rather than looking kept.
  const remember = async (texts: string[]) => {
    try {
      saveMemory(withRemembered(await loadMemory(), chat.language, texts, Date.now()));
      setRemembered(texts);
    } catch (e) {
      Alert.alert("Couldn't save what to remember", failureText(e, { next: 'Your feedback is still here.' }));
    }
  };
  const forgetOne = async (text: string) => {
    try {
      saveMemory(forget(await loadMemory(), chat.language, text));
      setRemembered((r) => r.filter((t) => t !== text));
    } catch (e) {
      Alert.alert("Couldn't save this change", failureText(e, { next: 'Try again.' }));
    }
  };
  const add = async (w: { word: string; english: string }) => {
    if (!deck) return;
    setAdded((a) => ({ ...a, [w.word]: 'adding' }));
    try {
      await api.queueNotes(chat.language, deck, [{ entry: w.word, meaning: w.english }], chat.language === 'th' ? await loadParticle() : undefined);
      setAdded((a) => ({ ...a, [w.word]: 'added' }));
      haptic.success();
    } catch {
      setAdded((a) => ({ ...a, [w.word]: 'failed' }));
    }
  };

  const name = chat.roles?.name ?? 'Them';
  // The box to type a line in, with Send: the footer when not holding to talk, and hands-free's while a line is fixed.
  const typingBox = (
            <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.s }}>
              <TextInput
                keyboardLanguage={info.speech}
                value={draft}
                onChangeText={setDraft}
                multiline
                autoCorrect={false}
                spellCheck={false}
                placeholder={`Your reply, in ${info.name}`}
                accessibilityLabel={`Your reply, in ${info.name}`}
                placeholderTextColor={c.textTertiary}
                selectionColor={c.accent}
                keyboardAppearance={dark ? 'dark' : 'light'}
                autoFocus={handsFree}
                style={{
                  ...type.body, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.xl, flex: 1,
                  borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.l, paddingVertical: space.s + 2, minHeight: MIN_TAP, maxHeight: 140,
                }}
              />
              <Tappable
                onPress={send}
                disabled={!canSend(chat, draft) || waiting}
                accessibilityRole="button"
                accessibilityLabel="Send"
                restOpacity={!canSend(chat, draft) || waiting ? 0.45 : 1}
                style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="arrow.up" size={18} color={c.onAccent} weight="bold" />
              </Tappable>
              {spoken.available && !handsFree ? (
                <Tappable
                  onPress={() => { haptic.select(); setTypingMode(false); }}
                  accessibilityRole="button"
                  accessibilityLabel="Speak instead"
                  style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Icon name="mic.fill" size={17} color={c.text} />
                </Tappable>
              ) : null}
            </View>
            <MissingKeyboardNote speechTag={info.speech} />
            <Text style={{ ...type.caption, color: c.textSecondary }}>{"Don't know a word? Write it in English in [brackets]. Tap a highlighted word for its meaning."}</Text>
            </>
  );
  if (feedback) {
    const mine = new Map(chat.lines.flatMap((l, i) => (l.speaker === 'you' ? [[i, l.text] as const] : [])));
    return (
      <Screen
        title="How it went"
        largeTitle={false}
        footer={(
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button variant="secondary" label={chat.friend ? 'Talk again' : 'Play it again'} style={{ flex: 1 }} onPress={onAgain} />
            <Button label="Done" style={{ flex: 1 }} onPress={onDone} />
          </View>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <CardSurface>
            <ScrollView contentContainerStyle={{ padding: space.xl, gap: space.m }}>
              <HowEarlierWent language={chat.language} outcomes={outcomesOf(chat.earlier ?? [], feedback.earlier)} />
              <SituationResult feedback={feedback} mine={mine} language={chat.language} look={look} lang={info.speech} voice={correctedVoice} takeOf={takes.of} lesson={<SituationLesson language={chat.language} lines={missedLines(feedback.lines, mine)} />} added={added} inDeck={(word) => wordInDeck(deck ?? undefined, word)} onAdd={deck ? (w) => void add(w) : null} />
              {chat.friend ? <JustTalkRemember language={chat.language} texts={remembered} onForget={(t) => void forgetOne(t)} /> : null}
            </ScrollView>
          </CardSurface>
        </View>
      </Screen>
    );
  }
  return (
    <View style={{ flex: 1, paddingBottom: keyboardPadding(keyboard, insets.bottom) }}>
      <Screen
        title="Conversation"
        largeTitle={false}
        lockGesture={chat.lines.some((l) => l.speaker === 'you')}
        toolbar={(
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button accessibilityLabel="Finish the conversation and get feedback" onPress={() => void finish()}>Finish</Stack.Toolbar.Button>
          </Stack.Toolbar>
        )}
        footer={chat.done ? (
          <Button label="See how you did" busy={waiting} onPress={() => void finish()} />
        ) : (
          <View style={{ gap: space.xs }}>
            {handsFree ? (
              <HandsFreeBar run={hands} name={name} lang={info.speech} look={look} typing={typingBox} status={retrying && !finishing ? TRYING_AGAIN : undefined} idle={finishing} />
            ) : holding ? (
              <>
                {draft ? <Text accessibilityLanguage={info.speech} style={{ ...type.body, color: c.text }}>{draft}</Text> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <View style={{ flex: 1 }}>
                    <HoldToTalk spoken={spoken} disabled={waiting || !canSend(chat, 'x')} onRelease={() => { sendWhenHeard.current = true; }} />
                  </View>
                  <Tappable
                    onPress={() => { haptic.select(); setTypingMode(true); }}
                    accessibilityRole="button"
                    accessibilityLabel="Type instead"
                    style={{ width: 52, height: 52, borderRadius: radius.pill, backgroundColor: c.fill, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Icon name="keyboard" size={18} color={c.text} />
                  </Tappable>
                </View>
                <ListeningNote spoken={spoken} language={info.name} />
                <Text style={{ ...type.caption, color: c.textSecondary }}>Hold to talk, let go to send. To write a word in [brackets], type instead.</Text>
              </>
            ) : typingBox}
          </View>
        )}
      >
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}>
          <CardSurface>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, gap: space.m }} {...scrollProps}
              onLayout={(e) => { sizes.current.view = e.nativeEvent.layout.height; }}
              onContentSizeChange={(_w, h) => { sizes.current.content = h; }}
            >
              <Text selectable style={{ ...type.headline, color: c.text, textAlign: 'center' }}>{chat.scene}</Text>
              {chat.roles && !chat.friend ? (
                <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{`You're ${chat.roles.you}. ${name} is ${chat.roles.them}.`}</Text>
              ) : null}
              {chat.again ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>One thing is different this time.</Text> : null}
              {chat.lines.map((l, i) => (l.speaker === 'them'
                ? <TheirLine key={i} turn={l.turn} name={name} look={look} lang={info.speech} heardOnly={heardOnly} onPlay={() => void say(l.turn)} lookup={(word, english) => api.wordMeaning(chat.language, word, english)} />
                : <MyLine key={i} text={l.text} look={look} lang={info.speech} />))}
              {waiting && (finishing || !chat.lines.length) ? (
                <View style={{ paddingVertical: space.l }}>
                  <MakingBody
                    title={finishing ? 'Getting feedback' : chat.friend ? `Calling ${name}` : 'Setting the scene'}
                    detail={retrying ? TRYING_AGAIN : finishing ? 'Going through your lines and picking out what to fix.' : chat.friend ? `${name} is about to say hello.` : 'Choosing who you are talking to and writing their first line.'}
                  />
                </View>
              ) : null}
              {waiting && !finishing && chat.lines.length ? (
                <WorkingLine text={retrying ? TRYING_AGAIN : `${name} is answering`} />
              ) : null}
              {chat.done && !waiting ? <Help>{`${name} ended the conversation.`}</Help> : null}
              {problem ? <ErrorNote centered={!chat.lines.length} message={problem.message} onRetry={problem.retry} /> : null}
              {chat.lines.length >= 30 && !chat.done ? <Help>This conversation is getting long. Finish when you're ready to see how it went.</Help> : null}
            </ScrollView>
          </CardSurface>
        </View>
      </Screen>
    </View>
  );
}
