import { useState } from 'react';
import { ScrollView } from 'react-native';
import type { SituationFeedback, SituationFocus } from '../../reader/api';
import { useApp } from '../AppContext';
import type { RegisterLevel } from '../../reader/registerLevel';
import { rehearsalOf, startChat, type Chat, type Partner } from '../../reader/situations';
import { Card, Help, Screen } from '../kit';
import { space, readable } from '../theme';
import type { ToolScreenProps } from './index';
import { SituationRehearse } from './SituationRehearse';
import { useToolLanguage } from './ToolScreen';
import { PickScene } from './SituationsPickScene';
import { Talk } from './SituationsTalk';

/**
 * Situations (server/reader situations.py), as Review's card (PracticeCard.tsx): a scene on a card, Another for the next
 * and Start (or type one of your own), then the conversation is the card, with Hold to talk or a field under it, and
 * How it went is a card with a ring for the lines right. Pick a scene or type one, then talk it through with Claude,
 * who plays the other person from the deck's words, each of their lines spoken by the phone's voice (or
 * by an Azure voice, a setting in Read & Listen's). Finish
 * asks for feedback on each of the owner's lines and words worth adding. The conversation lives here and
 * goes to the server with each turn; nothing is kept, and nothing grades a card or writes a note (Add
 * only puts a word in the note queue, for the note editor).
 */
export function SituationsTool({ tool, repo, readerApi, params, onClose }: ToolScreenProps) {
  const [language, setLanguage] = useToolLanguage(tool);
  const [chat, setChat] = useState<Chat | null>(null);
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

  if (!readerApi) {
    return (
      <Screen title={tool.title} largeTitle={false}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
          <Card><Help>Situations uses Read & Listen. Turn it on in Settings, Read & Listen.</Help></Card>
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
        onStart={(hands) => { setFeedback(null); setHandsFree(hands); setChat(startChat(rehearsal.language, rehearsal.scene, focus, rehearsal.words, sceneRegister, partner, rehearsal.prepared)); }}
        onPickOther={() => setOther(true)}
      />
    );
  }
  if (!chat) {
    return (
      <PickScene
        tool={tool}
        api={readerApi}
        language={language}
        onLanguage={setLanguage}
        heardOnly={heardOnly}
        onHeardOnly={setHeardOnly}
        focus={focus}
        onStart={(scene, hands) => { setFeedback(null); setHandsFree(hands); setChat(startChat(language, scene, focus)); }}
      />
    );
  }
  return (
    <Talk
      api={readerApi}
      repo={repo}
      chat={chat}
      onChat={setChat}
      heardOnly={heardOnly}
      handsFree={handsFree}
      feedback={feedback}
      onFeedback={setFeedback}
      onAgain={() => { setFeedback(null); setChat(startChat(chat.language, chat.scene, chat.focus, chat.words, chat.register, chat.partner, chat.prepared)); }}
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
