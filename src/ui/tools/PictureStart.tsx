import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { friendRoles } from '../../reader/justTalk';
import { LANGUAGES } from '../../reader/languages';
import { layOut } from '../../reader/picture/layout';
import { pictureScene, type ChatPicture } from '../../reader/picture/picture';
import { ROW_SAMPLE, START_DRAWING, START_SAMPLE } from '../../reader/picture/samples';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { footerGap, hairline, radius, smooth, space, type, useTheme } from '../theme';
import { useSpokenAnswer } from '../useSpokenAnswer';
import type { ToolScreenProps } from './index';
import { newPicture } from './newPicture';
import { PictureView } from './PictureView';
import { FootButton } from './PracticeCard';

const NOTHING = () => undefined;
const ROW = layOut(ROW_SAMPLE);
const MINE = layOut(START_SAMPLE);
const THEIRS = layOut(START_DRAWING, MINE);

/** Describing a picture, at the top of Situations' list: opens its start screen. */
export function PictureRow({ language, onPress }: { language: Language; onPress: () => void }) {
  const c = useTheme();
  const { name } = friendRoles(language);
  const edge = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, ...smooth } as const;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      scaleTo={0.985}
      style={{ ...edge, backgroundColor: c.surface, borderRadius: radius.l, padding: space.m, flexDirection: 'row', alignItems: 'center', gap: space.m }}
    >
      <PictureView spots={ROW} mine style={{ ...edge, width: '36%', maxWidth: 180, borderRadius: radius.m }} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ ...type.headline, color: c.text }}>{pictureScene(language)}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{`You get a picture. ${name} draws it from what you say.`}</Text>
      </View>
      <Icon name="chevron.right" size={13} color={c.textDim} />
    </Tappable>
  );
}

/** Its start screen, as the front of a card: a picture and a drawing of it, and what will happen. */
export function PictureStart({ language }: { language: Language }) {
  const c = useTheme();
  const { name, gender } = friendRoles(language);
  const framed = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.m, ...smooth } as const;
  const line = { ...type.body, color: c.textSecondary, textAlign: 'center', maxWidth: 340 } as const;
  return (
    <View style={{ gap: space.m, alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', gap: space.m, alignSelf: 'stretch', paddingBottom: space.s }}>
        <View style={{ flex: 1 }}><PictureView spots={MINE} mine style={framed} /></View>
        <View style={{ flex: 1 }}><PictureView spots={THEIRS} mine={false} style={framed} /></View>
      </View>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{pictureScene(language)}</Text>
      <Text style={line}>{`You get a picture that ${name} can't see. Say what's in it, and ${gender === 'female' ? 'she' : 'he'} draws it.`}</Text>
      <Text style={line}>Don't know a word? Tap the thing in your picture, then ask what it's called.</Text>
      <Text style={line}>At the end, you see how close it is.</Text>
    </View>
  );
}

/**
 * Its two ways to start: talking hands-free, with each of the friend's lines heard before its text shows, or with the
 * text there from the start. The first needs Answer by speaking for the language, and opens where that's turned on while it's off.
 */
export function PictureStartButtons({ repo, language, onStart }: {
  repo: ToolScreenProps['repo'];
  language: Language;
  /** `spoken`: Listen and speak was tapped rather than With the text. */
  onStart: (picture: ChatPicture, spoken: boolean) => void;
}) {
  const c = useTheme();
  const hearing = useSpokenAnswer(LANGUAGES[language].speech, { onHeard: NOTHING });
  const [making, setMaking] = useState<'spoken' | 'text' | null>(null);
  // Set while a picture is being made, so a second tap makes no second one; cleared by leaving, so it doesn't start then.
  const wanted = useRef<object | null>(null);
  useEffect(() => () => { wanted.current = null; }, []);
  const start = async (spoken: boolean) => {
    if (wanted.current) return;
    const mine = {};
    wanted.current = mine;
    haptic.tap();
    setMaking(spoken ? 'spoken' : 'text');
    const picture = await newPicture(repo, language);
    if (wanted.current === mine) onStart(picture, spoken);
  };
  return (
    <View style={{ gap: footerGap(c) }}>
      <View style={{ gap: space.s }}>
        <FootButton label="Listen and speak" icon="mic.fill" variant={hearing.available ? 'primary' : 'secondary'} busy={making === 'spoken'} onPress={() => { if (hearing.available) void start(true); else router.push('/speaking'); }} />
        <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>
          {hearing.available ? "Each line's text shows once you've answered it." : 'This needs Answer by speaking for this language. Tap to open Settings, Speaking.'}
        </Text>
      </View>
      <FootButton label="With the text" variant={hearing.available ? 'secondary' : 'primary'} busy={making === 'text'} onPress={() => void start(false)} />
    </View>
  );
}
