import React, { useState } from 'react';
import { View } from 'react-native';
import type { SituationFeedback, SituationTurn } from '../../reader/api';
import { keptLine } from '../../reader/corrections';
import { needsMeaning } from '../../reader/languages';
import { seenSaid, type Seen } from '../../reader/picture/games';
import { linesRight } from '../../reader/notMistake';
import { lineParts, linesToCheck, type Chat } from '../../reader/situations';
import { haptic } from '../haptics';
import { Segments, Tappable, Text, TextButton } from '../kit';
import { WorkingLine } from '../WorkingMark';
import { hairline, MIN_TAP, space, type, useTheme } from '../theme';
import { useSoundingButton, type PlaySound } from '../useSoundingButton';
import { RoundScore } from '../RoundScore';
import { PlayDot } from '../PlayCircle';
import { ADD_NOTE, AddWord, type AddingWords } from './AddWord';
import { ThingPicture } from './PictureView';
import { SituationLineResult, type LineLook, type TextLook } from './SituationLineResult';
import { SituationWhole } from './SituationWhole';
import { UnreadLine } from './UnreadLine';
import { myBubble, theirBubble } from './bubble';

/**
 * One of their lines in a Situation (SituationsTool.tsx): its words, a word outside the deck picked
 * out and glossed on a tap, a play button, and its English behind a tap. In "Heard only", the words
 * wait too: they show once the line is `answered`, or on Show the text where the learner may `peek`.
 */
export function TheirLine({ turn, name, look, lang, heardOnly, answered, peek, hidden, onPlay, loading, lookup }: {
  turn: SituationTurn;
  name: string;
  look: TextLook;
  lang: string;
  heardOnly: boolean;
  answered: boolean;
  /** Whether the text can be asked for before then. */
  peek: boolean;
  /** Its words wait whatever the setting: they say what the learner is being asked for. */
  hidden?: boolean;
  onPlay?: PlaySound;
  /** It plays by itself and its audio hasn't arrived (`useSoundWait`). */
  loading?: boolean;
  /** Asks the server for the meaning of a word Claude gave no gloss for (the line's English says which sense). */
  lookup?: (word: string, english: string) => Promise<string | null>;
}) {
  const c = useTheme();
  const button = useSoundingButton();
  const [english, setEnglish] = useState(false);
  const [read, setRead] = useState(!heardOnly || answered);
  // Kept once it has shown: a line that's sent back to say again takes nothing away.
  if (answered && !read) setRead(true);
  const shown = read && !hidden;
  const [tapped, setTapped] = useState<number | null>(null);
  // Meanings looked up by word index: null while asked for, '' when none came back.
  const [looked, setLooked] = useState<Record<number, string | null>>({});
  const word = tapped === null ? null : turn.words[tapped];
  const pick = (i: number) => {
    haptic.select();
    const next = tapped === i ? null : i;
    setTapped(next);
    const w = next === null ? null : turn.words[next];
    if (next === null || !w || !lookup || !needsMeaning(w) || looked[next]) return;
    setLooked((l) => ({ ...l, [next]: null }));
    lookup(w.text, turn.english).then(
      (meaning) => setLooked((l) => ({ ...l, [next]: meaning ?? '' })),
      () => setLooked((l) => ({ ...l, [next]: '' })),
    );
  };
  const known = word === null || tapped === null ? '' : word.gloss ?? word.parts ?? looked[tapped] ?? null;
  const lookingUp = known === null && !!lookup && word !== null && needsMeaning(word);
  const meaning = known ?? '';
  return (
    <View style={theirBubble(c)}>
      <Text style={{ ...type.headline, color: c.onSpeakerB }}>{name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        {shown ? (
          <Text accessibilityLanguage={lang} style={{ ...look, color: c.text, flexShrink: 1 }}>
            {turn.words.length ? turn.words.map((w, i) => (w.status === null ? w.text : (
              <Text
                key={i}
                onPress={() => pick(i)}
                accessibilityRole="button"
                accessibilityHint="Shows what it means"
                style={w.status === 'known' ? (tapped === i ? { backgroundColor: c.accentFill } : undefined) : { backgroundColor: c.highlight }}
              >
                {w.text}
              </Text>
            ))) : turn.line}
          </Text>
        ) : peek && !hidden ? (
          <TextButton label="Show the text" onPress={() => setRead(true)} style={{ flexShrink: 1 }} />
        ) : <UnreadLine height={look.lineHeight} />}
        {onPlay ? (
          <PlayDot label={`Play ${name}'s line`} playing={button.playing} loading={loading || button.loading} onPress={() => button.tap(onPlay)} />
        ) : null}
      </View>
      {word ? (
        <Text style={{ ...type.footnote, color: c.textSecondary }}>
          <Text accessibilityLanguage={lang}>{word.text}</Text>
          {`${word.translit ? ` (${word.translit})` : ''}${lookingUp ? '' : `: ${meaning || 'no meaning yet'}`}`}
        </Text>
      ) : null}
      {word && lookingUp ? <WorkingLine text="Looking up the meaning" /> : null}
      {!shown && (hidden || !peek) ? null : english ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{turn.english}</Text> : (
        <TextButton label="Show English" onPress={() => setEnglish(true)} style={{ alignSelf: 'flex-start' }} />
      )}
    </View>
  );
}

/** One of the owner's lines, an English word asked for in [brackets] set apart, with the thing in their picture it asks about or points at. A tap offers to go back to it (`tryAgain`). */
export function MyLine({ text, about, look, lang, onPress }: { text: string; about?: Seen; look: TextLook; lang: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={about ? `${text}. ${seenSaid(about)}` : text}
      accessibilityHint="Goes back to this line to say it again"
      scaleTo={0.99}
      style={about ? { ...myBubble(c), flexDirection: 'row', alignItems: 'center', gap: space.s, padding: space.s, paddingRight: space.m } : myBubble(c)}
    >
      {about ? <ThingPicture thing={about} /> : null}
      <Text accessibilityLanguage={lang} style={{ ...look, color: c.text, flexShrink: 1 }}>
        {lineParts(text).map((p, i) => (p.asked
          ? <Text key={i} style={{ ...type.callout, color: c.textSecondary, fontStyle: 'italic' }}>{p.text}</Text>
          : p.text))}
      </Text>
    </Tappable>
  );
}

/**
 * How it went, as the body of a card: a ring for how many of the owner's lines were right, then either those
 * lines alone, each with Claude's correction against it and a note, or the whole conversation (SituationWhole.tsx).
 * Under the owner's lines come the words worth adding, each with Add (to the note queue, filled in there and
 * saved in the note editor: nothing reaches the deck until it's saved).
 */
export function SituationResult({ chat, feedback, lesson, added, inDeck, onAdd, onPlay, onTryAgain, ...line }: LineLook & AddingWords & {
  chat: Chat;
  feedback: SituationFeedback;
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
  const mine = linesToCheck(chat);
  const right = linesRight(feedback);
  const switcher = (
    <Segments<'yours' | 'whole'> options={[{ value: 'yours', label: 'Your lines' }, { value: 'whole', label: 'Whole conversation' }]} value={view} onChange={setView} />
  );
  // A picture's own result has this score beside the drawing's (PictureResult.tsx).
  const score = feedback.lines.length && !chat.picture ? <RoundScore right={right} asked={feedback.lines.length} what="lines right" /> : null;
  if (view === 'whole') {
    return (
      <View style={{ gap: space.l, width: '100%' }}>
        {score}
        {switcher}
        <SituationWhole chat={chat} feedback={feedback} onPlay={onPlay} onTryAgain={onTryAgain} {...line} />
      </View>
    );
  }
  return (
    <View style={{ gap: space.l, width: '100%' }}>
      {score}
      {switcher}
      <View style={{ gap: space.m }}>
        {chat.checkFrom === undefined ? null : <Text style={{ ...type.overline, color: c.textSecondary }}>Your lines, this try</Text>}
        {feedback.lines.map((l, i) => (
          <View key={l.index} style={{ gap: space.xs, borderTopWidth: i ? hairline : 0, borderTopColor: c.border, paddingTop: i ? space.m : 0 }}>
            <SituationLineResult line={l} own={mine.get(l.index) ?? ''} retry={chat.retry} {...line} />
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
      {feedback.words.length ? (
        <View style={{ gap: space.s, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>Words to add</Text>
          {feedback.words.map((w) => (
            <View key={w.word} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP }}>
              <View style={{ flex: 1, gap: space.xs }}>
                <Text accessibilityLanguage={lang} style={{ ...look, color: c.text }}>{w.word}</Text>
                <Text style={{ ...type.subhead, color: c.textSecondary }}>{w.english}</Text>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>{w.why === 'asked' ? 'You asked for it' : 'You heard it'}</Text>
              </View>
              <AddWord word={w.word} english={w.english} added={added} inDeck={inDeck} onAdd={onAdd} />
            </View>
          ))}
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{ADD_NOTE}</Text>
        </View>
      ) : null}
    </View>
  );
}
