import { useState } from 'react';
import { ScrollView } from 'react-native';
import type { SituationFeedback, SituationFocus } from '../../reader/api';
import { useApp } from '../AppContext';
import type { RegisterLevel } from '../../reader/registerLevel';
import { rehearsalOf, startAgain, startChat, startFriendChat, withEarlier, type Chat, type Partner } from '../../reader/situations';
import type { Language } from '../../reader/api';
import { pastOf } from '../../reader/sceneHistory';
import { memorySent } from '../../reader/justTalk';
import { loadMemory } from '../../reader/justTalkStorage';
import { Screen } from '../kit';
import { space, readable } from '../theme';
import type { ToolScreenProps } from './index';
import { NeedsReadAndListen } from './NeedsReadAndListen';
import { keepScene } from './keepScene';
import { useEarlier } from './SituationEarlier';
import { SituationRehearse } from './SituationRehearse';
import { useToolLanguage } from './ToolScreen';
import { PickScene } from './SituationsPickScene';
import { Talk } from './SituationsTalk';

/**
 * Situations (server/reader situations.py): the scenes in a list, the ones done first (SituationsPickScene.tsx), or
 * one of your own, each with a card to start it from; then the conversation is the card, with Hold to talk or a field
 * under it, and How it went is a card with a ring for the lines right. Pick a scene, then talk it through with Claude,
 * who plays the other person from the deck's words, each of their lines spoken by the phone's voice (or
 * by an Azure voice, a setting in Read & Listen's). Finish
 * asks for feedback on each of the owner's lines and words worth adding. The conversation lives here and
 * goes to the server with each turn; what needed a fix is kept for the Mistakes page and brought back before
 * the next one (SituationEarlier.tsx). Nothing grades a card or writes a note (Add only puts a word in the
 * note queue, for the note editor).
 */
export function SituationsTool({ tool, repo, readerApi, params, onClose }: ToolScreenProps) {
  const [language, setLanguage] = useToolLanguage(tool);
  const [chat, setChatState] = useState<Chat | null>(null);
  // Each conversation started is a new Talk (its key), so Play it again asks for a first line and starts
  // with nothing left over from the last one; Talk itself asks only when it mounts.
  const [starts, setStarts] = useState(0);
  const setChat = (next: Chat | null) => { if (next && !next.lines.length) setStarts((n) => n + 1); setChatState(next); };
  const [heardOnly, setHeardOnly] = useState(false);
  // Talk hands-free (src/reader/handsFree.ts): the microphone opens by itself after each of their lines.
  const [handsFree, setHandsFree] = useState(false);
  const [feedback, setFeedback] = useState<SituationFeedback | null>(null);
  // Opened from a grammar topic's page (Your topics): the scene practices that topic.
  const focus = focusOf(params.focus);
  // Opened from a cram or a theme (Rehearse): its title is the scene and its words are worked in, until another scene is picked.
  const rehearsal = rehearsalOf(params);
  const [other, setOther] = useState(false);
  // The rehearsed cram's register to begin with; changing it here is for this scene only.
  const [sceneRegister, setSceneRegister] = useState<RegisterLevel | undefined>(rehearsal?.register);
  const [partner, setPartner] = useState<Partner>(rehearsal?.partner ?? 'scene');
  const settingsRegister = useApp().reader.settings?.register;
  // What was corrected last time, shown before a conversation and brought back in it.
  const { earlier, reload } = useEarlier(readerApi, chat?.language ?? (rehearsal && !other ? rehearsal.language : language));
  // Just talk: a call with the language's friend, sent what they remember, read fresh for each call.
  const callFriend = async (l: Language, hands: boolean) => {
    const memory = await loadMemory();
    setFeedback(null);
    setHandsFree(hands);
    setChat(withEarlier(startFriendChat(l, memorySent(memory, l), memory.on), earlier));
  };

  if (!readerApi) {
    return (
      <Screen title={tool.title} largeTitle={false}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <NeedsReadAndListen name={tool.title} body={tool.summary} />
        </ScrollView>
      </Screen>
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
        onStart={(hands) => { setFeedback(null); setHandsFree(hands); setChat(withEarlier(startChat(rehearsal.language, rehearsal.scene, focus, rehearsal.words, sceneRegister, partner, rehearsal.prepared), earlier)); }}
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
        onStart={(scene, hands, past) => { setFeedback(null); setHandsFree(hands); setChat(withEarlier(past ? startAgain(past, { focus }) : startChat(language, scene, focus), earlier)); }}
        earlier={earlier}
        onJustTalk={focus ? undefined : (hands) => void callFriend(language, hands)}
      />
    );
  }
  return (
    <Talk
      key={starts}
      api={readerApi}
      repo={repo}
      chat={chat}
      onChat={setChatState}
      heardOnly={heardOnly}
      handsFree={handsFree}
      feedback={feedback}
      // The feedback kept and settled corrections: the next conversation brings back what's left.
      onFeedback={(f) => { setFeedback(f); if (f) { reload(); void keepScene(chat, f); } }}
      onAgain={() => {
        if (chat.friend) { void callFriend(chat.language, handsFree); return; }
        // A scene is played again with the same person and one thing different; a rehearsal with the person it's for has no part to keep.
        const past = feedback && chat.partner !== 'tutor' ? pastOf(chat, feedback, Date.now()) : null;
        setFeedback(null);
        setChat(withEarlier(past ? startAgain(past, chat) : startChat(chat.language, chat.scene, chat.focus, chat.words, chat.register, chat.partner, chat.prepared), earlier));
      }}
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
