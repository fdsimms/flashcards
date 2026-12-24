import { router } from 'expo-router';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { FRIENDS, rememberedFor, type Memory } from '../../reader/justTalk';
import { LANGUAGES } from '../../reader/languages';
import type { Starter } from '../../reader/situations';
import { haptic } from '../haptics';
import { Button, Help, Text, TextButton } from '../kit';
import { CardStack } from '../CardPile';
import { radius, smooth, space, type, usePaper, useTheme } from '../theme';
import { useSpokenAnswer } from '../useSpokenAnswer';
import { StarterChoice } from './SituationOpening';

const NOTHING = () => undefined;

/** The friend's initial in a round badge: who the call is with, at a glance. */
export function FriendBadge({ language, size }: { language: Language; size: number }) {
  const c = useTheme();
  return (
    <View accessible={false} style={{ width: size, height: size, borderRadius: radius.pill, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' }}>
      <Text maxFontSizeMultiplier={1} style={{ fontSize: size * 0.45, fontWeight: '700', color: c.accentInk }}>{FRIENDS[language].name.slice(0, 1)}</Text>
    </View>
  );
}

/**
 * Just talk, on a card on the table over Situations' scenes (justTalk.ts): a call with the language's friend about anything,
 * started hands-free when Answer by speaking is on for the language. Shows the newest thing the friend
 * remembers, and opens the list of all of it.
 */
export function JustTalkCard({ language, memory, starter, onStarter, onStart }: {
  language: Language;
  /** Null while it's read. */
  memory: Memory | null;
  /** Who says the first line. */
  starter: Starter;
  onStarter: (starter: Starter) => void;
  /** `handsFree`: Call was tapped rather than Type instead. */
  onStart: (handsFree: boolean) => void;
}) {
  const c = usePaper();
  const info = LANGUAGES[language];
  const { name } = FRIENDS[language];
  const hearing = useSpokenAnswer(info.speech, { onHeard: NOTHING });
  const latest = memory?.on ? rememberedFor(memory, language)[0] : undefined;
  return (
    <CardStack>
      <View style={{ gap: space.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <FriendBadge language={language} size={48} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ ...type.sheetTitle, color: c.text }}>{`Just talk with ${name}`}</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>{`Talk about anything in ${info.name}, using words from your deck.`}</Text>
          </View>
        </View>
        {latest ? (
          <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m, gap: 2 }}>
            <Text style={{ ...type.overline, color: c.textSecondary }}>{`${name} remembers`}</Text>
            <Text style={{ ...type.subhead, color: c.textBody }}>{latest.text}</Text>
          </View>
        ) : null}
        <StarterChoice starter={starter} onStarter={onStarter} name={name} />
        {hearing.available ? (
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button variant="secondary" label="Type instead" style={{ flex: 1 }} onPress={() => { haptic.tap(); onStart(false); }} />
            <Button label={`Call ${name}`} style={{ flex: 1 }} onPress={() => { haptic.tap(); onStart(true); }} />
          </View>
        ) : (
          <View style={{ gap: space.xs }}>
            <Button label={`Talk with ${name}`} onPress={() => { haptic.tap(); onStart(false); }} />
            <Help>To talk hands-free, turn on Answer by speaking for this language in Settings, Speaking.</Help>
          </View>
        )}
        {memory?.on ? <TextButton label={`What ${name} remembers`} onPress={() => router.push({ pathname: '/just-talk-memory', params: { language } })} /> : null}
      </View>
    </CardStack>
  );
}
