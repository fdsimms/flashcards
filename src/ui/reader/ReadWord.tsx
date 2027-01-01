import React from 'react';
import { Pressable, View, type GestureResponderEvent, type ViewInstance } from 'react-native';
import type { TextGrammar, Word } from '../../reader/api';
import { spaceWidth, wordBaselineShift, wordFontSize, type ReadFont } from '../../reader/fonts';
import type { HideableMark } from '../../reader/marks';
import { slotWidth, type SlotView } from '../../reader/formQuiz';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { FadeIn } from '../motion';
import { MIN_TAP, radius, useTheme, smooth } from '../theme';

/**
 * One word of a text, with the marks it wears (the key in ReaderKey.tsx explains them): a fill
 * behind a word outside the deck or a name, gold bold text on a practice word, an
 * underline for its grammar point, a blue underline once marked unknown. Also the sample beside each
 * switch in the key, so the key can't drift from how a word is drawn.
 */

export type PhrasePart = 'only' | 'first' | 'middle' | 'last';

/**
 * A selected phrase is drawn as one band across its pieces, spaces and punctuation included: each
 * piece fills its own box and draws a bar along its bottom edge. Only the top corners at the
 * phrase's two ends are rounded, so the band reads the same where the phrase wraps onto a second
 * line (an outline had ends to close at every wrap, and drew open boxes there). Like the selection
 * ring, the bar is an overlay, so the band moves nothing.
 */
export function phraseCorners(part: PhrasePart) {
  const r = radius.s - 2;
  const left = part === 'only' || part === 'first' ? r : 0;
  const right = part === 'only' || part === 'last' ? r : 0;
  return { borderTopLeftRadius: left, borderTopRightRadius: right, borderBottomLeftRadius: 0, borderBottomRightRadius: 0 };
}

export function PhraseBar() {
  const c = useTheme();
  return <View pointerEvents="none" style={{ position: 'absolute', right: 0, bottom: 0, left: 0, height: 2, backgroundColor: c.accent }} />;
}

export type ReadTextStyle = { fontSize: number; lineHeight: number; font: ReadFont };

export function WordView({ word, besideNumber = false, grammar, textStyle, flagged, highlighted, named, selected, heard = false, found = false, hidden = [], phrasePart = null, playing = false, spoken = false, shaded = false, slot = null, onPress, onLongPress, viewRef }: {
  word: Word;
  /** A space with a number on a side (`besideNumber`, wordLayout.ts): drawn narrower in Thai. */
  besideNumber?: boolean;
  grammar: TextGrammar | null;
  textStyle: ReadTextStyle;
  flagged: boolean;
  highlighted: boolean;
  /** A name the model marked, with names marked on. */
  named: boolean;
  selected: boolean;
  /** A word the learner started lately, in a video or an episode (Heard in the wild, src/reader/heardWords.ts): a gold underline. */
  heard?: boolean;
  /** Holds what the transcript is being searched for (src/reader/transcriptSearch.ts): filled like a highlight. */
  found?: boolean;
  /** Marks the reader switched off in the key: not drawn, though the word still has them (a tap still shows its grammar). */
  hidden?: readonly HideableMark[];
  /** Where it sits in the selected phrase, if it's in one. */
  phrasePart?: PhrasePart | null;
  /** The phrase's first word, while its last is being chosen: ringed like a tapped word. */
  /** In a line the phrase being selected can't reach. */
  /** In the line being played, in a story read as continuous text (a line row is shaded as a whole). */
  playing?: boolean;
  /** Being spoken now, as the line plays (useSpokenWords). */
  spoken?: boolean;
  /** In Watch, whose line being said is shaded, so the word being said takes a fill that shows on that. */
  shaded?: boolean;
  /** A word hidden behind a fill-in slot (reader/formQuiz.ts): `open` draws the pill instead of the word, `right` tints the word it was answered with. */
  slot?: SlotView;
  onPress: (word: Word, x: number, y: number) => void;
  /** Held: starts selecting a phrase by dragging (usePhraseDrag). */
  onLongPress?: (word: Word, e: GestureResponderEvent) => void;
  /** The word's view, measured when a phrase is dragged. */
  viewRef?: (v: ViewInstance | null) => void;
}) {
  const c = useTheme();
  if (word.status === null) {
    // A space becomes a gap; punctuation is shown but can't be tapped. Inside a selected phrase
    // either one is built the way a tapped word is (padding around a Text with a transparent bottom
    // border), not given a computed height: the font can measure a word's Text a little taller than
    // its lineHeight, and a gap at lineHeight + 4.5 then sat about a point shorter, so the phrase's
    // bar stepped up at every space.
    const gap = spaceWidth(textStyle.font, textStyle.fontSize, besideNumber, word.text);
    const textBox = { fontSize: wordFontSize(textStyle.font, textStyle.fontSize, word.text), lineHeight: textStyle.lineHeight, fontFamily: textStyle.font.fontFamily };
    const piece = word.text.trim()
      ? <Text style={{ ...textBox, color: c.text }}>{word.text}</Text>
      : <View style={{ width: gap }} />;
    if (!phrasePart && !playing) return piece;
    const filled = phrasePart || playing;
    const boxed = word.text.trim()
      ? <Text style={{ ...textBox, color: c.text, borderBottomWidth: 1.5, borderBottomColor: 'transparent' }}>{word.text}</Text>
      : <Text style={{ ...textBox, width: gap, borderBottomWidth: 1.5, borderBottomColor: 'transparent' }}>{' '}</Text>;
    return (
      <View style={[
        filled ? { backgroundColor: phrasePart ? c.accentFill : c.fill, paddingVertical: 1.5 } : null,
      ]}>
        {filled ? boxed : piece}
        {phrasePart ? <PhraseBar /> : null}
      </View>
    );
  }
  if (slot === 'open') return <QuizSlot word={word} textStyle={textStyle} onPress={onPress} />;
  const ringed = selected;
  const shift = wordBaselineShift(textStyle.font, textStyle.fontSize, word.text);
  const stretch = word.stretch && !hidden.includes('stretch');
  const showFlag = flagged && !hidden.includes('marked');
  const role = grammar && !hidden.includes(grammar.role === 'practice' ? 'practice' : grammar.role === 'avoid' ? 'avoid' : 'known') ? grammar.role : null;
  // A fill behind the glyphs, not the whole box: the box is as tall as Thai's stacked marks need,
  // which is far taller than the letters, so a full-height fill read as a block.
  const bandInset = Math.max(0, (textStyle.lineHeight - textStyle.fontSize * 1.1) / 2);
  // The word being spoken takes the band over a highlight or a name, as it moves on in a moment.
  const band = ringed || phrasePart ? null : spoken ? (shaded ? c.spokenOnLine : c.spoken) : slot === 'right' ? c.goodFill : highlighted || found ? c.highlight : named ? c.nameFill : null;
  const underline: { width: number; style: 'solid' | 'dashed'; color: string } | null = showFlag
    ? { width: 2, style: 'solid', color: c.countNew }
    : role === 'practice' ? { width: 1.5, style: 'solid', color: c.onSpeakerB }
    : role === 'avoid' ? { width: 1.5, style: 'dashed', color: c.textTertiary }
    : role === 'review' || role === 'unset' ? { width: 1, style: 'solid', color: c.textTertiary }
    : heard ? { width: 2, style: 'solid', color: c.accent }
    : null;
  return (
    <Pressable
      ref={viewRef}
      onPress={(e) => onPress(word, e.nativeEvent.pageX, e.nativeEvent.pageY)}
      onLongPress={onLongPress ? (e) => onLongPress(word, e) : undefined}
      delayLongPress={350}
      accessibilityRole="button"
      accessibilityLabel={[word.text, word.stretch && 'practice word', grammar && grammar.name, highlighted && 'not in your deck', named && 'name', flagged && 'marked unknown', heard && 'new in your deck']
        .filter(Boolean).join(', ')}
      accessibilityHint="Shows what this word means"
      style={{
        // Thai has no spaces between words, so tappable words sit flush and only real spaces in the
        // text show as gaps. The selection ring is an overlay inside the word's own box: a border
        // cancelled by a negative margin pushed each box past its slot and overlapped its neighbors.
        // A playing line is one band, so its words are square and flush; a phrase or a ring inside it keeps its own corners.
        borderRadius: playing && !phrasePart && !ringed ? 0 : radius.s - 2, paddingVertical: 1.5,
        backgroundColor: ringed || phrasePart ? c.accentFill : playing ? c.fill : undefined,
        ...(phrasePart && !ringed ? phraseCorners(phrasePart) : null),
      }}
    >
      {band ? (
        // Fades in as the voice reaches the word; it clears when the next one takes over.
        <FadeIn style={{ position: 'absolute', top: bandInset, bottom: bandInset, left: 0, right: 0, borderRadius: radius.s - 2, ...smooth, backgroundColor: band }} />
      ) : null}
      {phrasePart && !ringed ? <PhraseBar /> : null}
      {ringed ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.s - 2, ...smooth, borderWidth: 1.5, borderColor: c.accent }}
        />
      ) : null}
      <Text
        style={[
          { fontSize: wordFontSize(textStyle.font, textStyle.fontSize, word.text), lineHeight: textStyle.lineHeight, fontFamily: textStyle.font.fontFamily, color: stretch ? c.accent : c.text },
          // A number drawn smaller than the Thai is moved down so the two share a baseline (wordBaselineShift).
          shift ? { transform: [{ translateY: shift }] } : null,
          stretch ? textStyle.font.emphasis : null,
          // Every word has the same transparent bottom border so a row stays aligned; the visible
          // underline is drawn below, as a line under the glyphs rather than under the line box.
          { borderBottomWidth: 1.5, borderBottomColor: 'transparent' },
        ]}
      >
        {word.text}
      </Text>
      {underline ? (
        // A bottom border on a View, not textDecoration: iOS draws a text underline through Thai's
        // below-the-line vowels and consonant feet. It sits at the bottom of the glyph area (the
        // same inset the band uses), not the bottom of the line box, which is far lower for Thai.
        // Solid when practiced, dashed when it slipped in while avoided, thin gray when it's a known
        // point worked in or not set yet; a marked word's blue line takes its place.
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 3 + bandInset, borderBottomWidth: underline.width, borderStyle: underline.style, borderBottomColor: underline.color }} />
      ) : null}
    </Pressable>
  );
}

/**
 * A word hidden for the form quiz: a solid pill with a question mark, as wide as the word so the line
 * wraps where it would have, and as tall as a line of text so it sits in the row like a word. It says
 * nothing of the word (VoiceOver included), since the word is the answer. A tap opens the sheet.
 */
function QuizSlot({ word, textStyle, onPress }: { word: Word; textStyle: ReadTextStyle; onPress: (word: Word, x: number, y: number) => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={(e) => { haptic.tap(); onPress(word, e.nativeEvent.pageX, e.nativeEvent.pageY); }}
      accessibilityRole="button"
      accessibilityLabel="Fill in the missing word"
      accessibilityHint="Opens a short exercise"
      scaleTo={0.94}
      hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
      style={{
        width: slotWidth(word, textStyle.fontSize, MIN_TAP), height: Math.round(textStyle.fontSize * 1.4), borderRadius: radius.pill,
        marginHorizontal: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent,
      }}
    >
      <Icon name="questionmark" size={Math.round(textStyle.fontSize * 0.7)} color={c.onAccent} weight="bold" />
    </Tappable>
  );
}
