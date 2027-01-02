import React, { useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { needsFullWidth } from '../../core/bubbleWidth';
import type { Language, SituationFeedback, SituationTurn } from '../../reader/api';
import { keptLine } from '../../reader/corrections';
import { seenSaid, type Seen } from '../../reader/picture/games';
import { sinceThen } from '../../reader/carryOn';
import { lineCorrected, linesRight } from '../../reader/notMistake';
import { lineParts, linesToCheck, type Chat } from '../../reader/situations';
import { haptic } from '../haptics';
import { Icon, Segments, Tappable, Text, TextButton } from '../kit';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { useSoundingButton, type PlaySound } from '../useSoundingButton';
import { RoundScore } from '../RoundScore';
import { PlayDot } from '../PlayCircle';
import { ADD_NOTE, WordRow, type AddingWords } from './AddWord';
import { ThingPicture } from './PictureView';
import { SituationLineResult, type LineLook, type TextLook } from './SituationLineResult';
import { SituationWhole } from './SituationWhole';
import { TheirWords } from './TheirWords';
import { UnreadLine } from './UnreadLine';
import { myBubble, theirBubble } from './bubble';

/**
 * One of their lines in a Situation (SituationsTool.tsx): its words to tap (TheirWords.tsx), a play
 * button, and its English behind a tap. In "Heard only", the words wait too: they show once the line
 * is `answered`, or on Show the text.
 */
export function TheirLine({ turn, name, language, look, lang, heardOnly, answered, hidden, onPlay, loading }: {
  turn: SituationTurn;
  name: string;
  language: Language;
  look: TextLook;
  lang: string;
  heardOnly: boolean;
  answered: boolean;
  /** Its words wait whatever the setting: they say what the learner is being asked for. */
  hidden?: boolean;
  onPlay?: PlaySound;
  /** It plays by itself and its audio hasn't arrived (`useSoundWait`). */
  loading?: boolean;
}) {
  const c = useTheme();
  const button = useSoundingButton();
  const [english, setEnglish] = useState(false);
  const [read, setRead] = useState(!heardOnly || answered);
  // Kept once it has shown: a line that's sent back to say again takes nothing away.
  if (answered && !read) setRead(true);
  const shown = read && !hidden;
  const { width, fontScale } = useWindowDimensions();
  const wide = shown && needsFullWidth(turn.line, look.fontSize * fontScale, width);
  return (
    <View style={wide ? { ...theirBubble(c), width: '88%' } : theirBubble(c)}>
      <Text style={{ ...type.headline, color: c.onSpeakerB }}>{name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        {shown ? (
          <View style={wide ? { flex: 1 } : { flexShrink: 1 }}>
            <TheirWords turn={turn} language={language} look={look} lang={lang} />
          </View>
        ) : !hidden ? (
          <TextButton label="Show the text" onPress={() => setRead(true)} style={{ flexShrink: 1 }} />
        ) : <UnreadLine height={look.lineHeight} />}
        {onPlay ? (
          <PlayDot label={`Play ${name}'s line`} playing={button.playing} loading={loading || button.loading} onPress={() => button.tap(onPlay)} />
        ) : null}
      </View>
      {hidden ? null : english ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{turn.english}</Text> : (
        <TextButton label="Show English" onPress={() => setEnglish(true)} style={{ alignSelf: 'flex-start' }} />
      )}
    </View>
  );
}

/**
 * One of the owner's lines, an English word asked for in [brackets] set apart, with the thing in their picture it asks about or
 * points at. A tap on it, or on the arrow beside it, offers to go back to it (`tryAgain`). The arrow is the owner's choice,
 * 2 January 2027, from a mock, over a button with words under the newest line alone: nothing said that a line could be tapped.
 */
export function MyLine({ text, about, look, lang, onPress }: { text: string; about?: Seen; look: TextLook; lang: string; onPress: () => void }) {
  const c = useTheme();
  const back = () => { haptic.tap(); onPress(); };
  const bubble = { ...myBubble(c), maxWidth: undefined, flexShrink: 1 } as const;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: space.s }}>
      {/* The line beside it is the same button, with its words, for VoiceOver. */}
      <View accessibilityElementsHidden>
        <Tappable onPress={back} scaleTo={0.92} style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="arrow.uturn.backward" size={16} color={c.accent} weight="semibold" />
        </Tappable>
      </View>
      <Tappable
        onPress={back}
        accessibilityRole="button"
        accessibilityLabel={about ? `${text}. ${seenSaid(about)}` : text}
        accessibilityHint="Goes back to this line to say it again"
        scaleTo={0.99}
        style={about ? { ...bubble, flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.s, paddingRight: space.m } : bubble}
      >
        {about ? <ThingPicture thing={about} /> : null}
        <Text accessibilityLanguage={lang} style={{ ...look, color: c.text, flexShrink: 1 }}>
          {lineParts(text).map((p, i) => (p.asked
            ? <Text key={i} style={{ ...type.callout, color: c.textSecondary, fontStyle: 'italic' }}>{p.text}</Text>
            : p.text))}
        </Text>
      </Tappable>
    </View>
  );
}

/** Whether a line has a word to add under it, which is shown only against its correction. */
const hasLineWords = (lines: SituationFeedback['lines']) => lines.some((l) => lineCorrected(l) && !!l.new_words?.length);

/**
 * How it went, as the body of a card: a ring for how many of the owner's lines were right, then either those
 * lines alone, each with Claude's correction against it and a note, or the whole conversation (SituationWhole.tsx).
 * Under a corrected line come the words its correction needed, and under the owner's lines the other words worth adding, each with Add (to the note queue, filled in there and
 * saved in the note editor: nothing reaches the deck until it's saved). In a conversation carried on after feedback
 * (src/reader/carryOn.ts) these are the lines said since, and the ring and the whole conversation have all of them.
 */
export function SituationResult({ chat, feedback: whole, partway, lesson, added, inDeck, onAdd, onPlay, onTryAgain, ...line }: LineLook & AddingWords & {
  chat: Chat;
  feedback: SituationFeedback;
  /** It was paused for this, and can go on. */
  partway: boolean;
  /** What to do with the corrected lines, under them (SituationLesson.tsx). */
  lesson?: React.ReactNode;
  /** Plays one of their lines. */
  onPlay: (turn: SituationTurn) => ReturnType<PlaySound>;
  /** Goes back to just before the owner's line at this index, to say it again. */
  onTryAgain: (index: number) => void;
}) {
  const c = useTheme();
  const [view, setView] = useState<'yours' | 'whole'>('yours');
  const { look, lang } = line;
  const adding = { added, inDeck, onAdd };
  const feedback = sinceThen(chat, whole);
  const mine = linesToCheck(chat);
  // A word under a line isn't listed again at the bottom.
  const under = new Set(feedback.lines.flatMap((l) => (lineCorrected(l) ? l.new_words ?? [] : [])).map((w) => w.word.toLowerCase()));
  const words = feedback.words.filter((w) => !under.has(w.word.toLowerCase()));
  const switcher = (
    <Segments<'yours' | 'whole'> options={[{ value: 'yours', label: 'Your lines' }, { value: 'whole', label: 'Whole conversation' }]} value={view} onChange={setView} />
  );
  // A picture's own result has this score beside the drawing's (PictureResult.tsx).
  const score = whole.lines.length && !chat.picture ? <RoundScore title={partway ? 'So far' : undefined} right={linesRight(whole)} asked={whole.lines.length} what="lines right" /> : null;
  const address = feedback.address ? (
    <View style={{ gap: space.xs, borderWidth: hairline, borderColor: c.border, borderRadius: radius.m, ...smooth, padding: space.m }}>
      <Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary }}>How you addressed them</Text>
      <Text style={{ ...type.body, color: c.text }}>{feedback.address}</Text>
    </View>
  ) : null;
  if (view === 'whole') {
    return (
      <View style={{ gap: space.l, width: '100%' }}>
        {score}
        {switcher}
        {address}
        <SituationWhole chat={chat} feedback={whole} onPlay={onPlay} onTryAgain={onTryAgain} {...line} {...adding} />
        {adding.onAdd && hasLineWords(whole.lines) ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{ADD_NOTE}</Text> : null}
      </View>
    );
  }
  return (
    <View style={{ gap: space.l, width: '100%' }}>
      {score}
      {switcher}
      {address}
      <View style={{ gap: space.m }}>
        {chat.checkFrom === undefined ? null : <Text style={{ ...type.overline, color: c.textSecondary }}>{chat.soFar ? 'Your lines since the last feedback' : 'Your lines, this try'}</Text>}
        {feedback.lines.map((l, i) => (
          <View key={l.index} style={{ gap: space.xs, borderTopWidth: i ? hairline : 0, borderTopColor: c.border, paddingTop: i ? space.m : 0 }}>
            <SituationLineResult line={l} own={mine.get(l.index) ?? ''} retry={chat.retry} {...line} {...adding} />
          </View>
        ))}
        {feedback.lines.length < mine.size ? (
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Claude said nothing about ${mine.size - feedback.lines.length} of your lines.`}</Text>
        ) : null}
        {feedback.kept ? (
          <Text style={{ ...type.footnote, color: c.textSecondary, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>{keptLine(feedback.kept)}</Text>
        ) : null}
        {lesson}
      </View>
      {words.length ? (
        <View style={{ gap: space.s, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>Words to add</Text>
          {words.map((w) => <WordRow key={w.word} word={w.word} english={w.english} why={w.why === 'asked' ? 'You asked for it' : 'You heard it'} look={look} lang={lang} {...adding} />)}
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{ADD_NOTE}</Text>
        </View>
      ) : adding.onAdd && hasLineWords(feedback.lines) ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{ADD_NOTE}</Text> : null}
    </View>
  );
}
