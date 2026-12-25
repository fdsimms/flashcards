import React from 'react';
import { View } from 'react-native';
import { talkSummary, type CramTalk as Talk } from '../../core/cram';
import type { Repo } from '../../db/repo';
import type { Language } from '../../reader/api';
import type { TextSize } from '../../reader/fonts';
import { LANGUAGES } from '../../reader/languages';
import { Real } from '../Ghost';
import { haptic } from '../haptics';
import { Card, Icon, Tappable, Text } from '../kit';
import { MIN_TAP, space, type, useTheme } from '../theme';
import { useRecordedVoice } from '../useRecordedVoice';
import { TalkLine } from './TalkLine';
import { useCardGlossing } from '../useCardGlossing';
import { useTalkGlosses } from './useTalkGlosses';

/**
 * A talking point on a cram's page. Folded, it's its title and what it holds ("3 to say · 2 they may
 * ask · 1 to ask"); a tap opens it to `TalkBody`. The ⋯ button opens `onMenu` (edit a line, remove it).
 */
export function CramTalk({ repo, talk, language, size, open, onToggle, onMenu }: {
  repo: Repo;
  talk: Talk;
  language: Language | undefined;
  size: TextSize;
  open: boolean;
  onToggle: () => void;
  onMenu: () => void;
}) {
  const c = useTheme();
  const overline = { ...type.footnote, color: c.textSecondary, fontWeight: '600' as const };
  return (
    <Card style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Tappable onPress={() => { haptic.select(); onToggle(); }} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={talk.title} style={{ flex: 1, gap: space.xs, minHeight: 44, justifyContent: 'center' }}>
          <Text style={overline}>{talk.title.toUpperCase()}</Text>
          {!open ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{talkSummary(talk)}</Text> : null}
        </Tappable>
        <Tappable onPress={onMenu} hitSlop={(MIN_TAP - 22) / 2} accessibilityRole="button" accessibilityLabel={`More for "${talk.title}"`}>
          <Icon name="ellipsis.circle" size={22} color={c.accent} />
        </Tappable>
      </View>
      {open ? <TalkBody repo={repo} talk={talk} language={language} size={size} /> : null}
    </Card>
  );
}


/**
 * What a talking point holds, in the order it's used at a lesson: what you'll say, the questions the
 * other person may ask with your answer, and the questions you could ask them. Each line is read aloud when
 * tapped (in the cram's language, when Read & Listen knows it), with a word you hadn't studied
 * underlined. The cram's page, its first planning step and lesson mode's ideas show it the same way.
 */
export function TalkBody({ repo, talk, language, size }: { repo: Repo; talk: Talk; language: Language | undefined; size: TextSize }) {
  const c = useTheme();
  const voice = useRecordedVoice(repo);
  const info = language ? LANGUAGES[language] : undefined;
  const say = (text: string) => (info ? voice.say(text, info.speech) : undefined);
  const unknown = talk.unknown ?? [];
  const glossFor = useTalkGlosses(useCardGlossing(repo), language, talk);
  const overline = { ...type.footnote, color: c.textSecondary, fontWeight: '600' as const };
  return (
    <>
      {talk.says?.length ? <Real><Text style={overline}>WHAT YOU'LL SAY</Text></Real> : null}
      {talk.says?.map((l) => <TalkLine key={l.text} text={l.text} english={l.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(l.text, l.english)} />)}
      {talk.expects?.length ? <Real><Text style={{ ...overline, paddingTop: space.xs }}>THEY MAY ASK YOU</Text></Real> : null}
      {talk.expects?.map((e) => (
        <View key={e.question.text}>
          <TalkLine text={e.question.text} english={e.question.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(e.question.text, e.question.english)} />
          <View style={{ borderLeftWidth: 3, borderLeftColor: c.accentFill, paddingLeft: space.s + 2, marginTop: 2 }}>
            <TalkLine text={e.answer.text} english={e.answer.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(e.answer.text, e.answer.english)} scale={0.9} />
          </View>
        </View>
      ))}
      {talk.questions.length ? <Real><Text style={{ ...overline, paddingTop: space.xs }}>YOU COULD ASK THEM</Text></Real> : null}
      {talk.questions.map((q) => <TalkLine key={q.text} text={q.text} english={q.english} language={language} size={size} unknown={unknown} onSay={say} gloss={glossFor(q.text, q.english)} />)}
    </>
  );
}
