import React, { useMemo, useState } from 'react';
import { QUIET_ICON, QUIET_PLAY_LABEL, useQuietPlay } from './quietPlay';
import { useWindowDimensions, View, type TextStyle } from 'react-native';
import type { SFSymbol } from 'expo-symbols';
import { GENDER_WORDS, SHOW_MEANING } from '../core/cards';
import { NoteIcon } from './NoteIcon';
import { NOT_PREFIX } from '../core/synonyms';
import { leadingArticle, withArticle, type Gender } from '../core/gender';
import { splitForm } from '../core/nounAnswer';
import type { Segment } from '../core/highlight';
import { DEFAULT_THAI_TEXT_SIZE, hasCyrillic, hasThai,japaneseFont, thaiTextStyle, withThaiLineHeight, type ThaiTextSize } from '../core/script';
import { toneSpans } from '../core/toneColors';
import type { ClassSpan } from '../core/thaiClass';
import { CLASS_COLORS } from '../tools/thai/letters';
import { headwordSize, keptOnOneLine, ONE_LINE_MIN_SCALE } from '../core/headwordSize';
import { registerLook } from '../core/register';
import type { RenderedSide } from '../core/types';
import { COUNTS_ITSELF } from '../core/thaiCounting';
import { READABLE_WIDTH } from '../core/wide';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { toneColor } from './toneColor';
import { MIN_TAP, aspectColor, aspectFill, hairline, radius, smooth, space, type, useTheme, type Colors } from './theme';
import { WordTarget, type CardJump } from './useCardJump';
import { useCardTextScale, useFont } from './AppFont';
import { Ruby } from './Ruby';
import type { FuriganaSetting, Run } from '../core/furigana';
import { CardSentence } from './CardSentence';
import { AspectChip } from './AspectChip';
import { IpaPill } from './IpaPill';
import { TableRow } from './TableRow';
import { NorwegianToneChip } from './NorwegianToneChip';
import { PitchReading } from './PitchReading';
import { ipaLanguageFor } from '../tools/ipaGuide';
import { TranslationRow } from './TranslationRow';
import { EDIT_ICON_ROOM, EditableField } from './EditableField';
import { formattedRuns } from '../core/formatting';
import { fieldToEditText } from '../core/noteEditing';
import type { EditableField as FieldName } from '../core/editField';
import type { SentenceGloss } from './useCardGlosses';
import { SenseContrastBox, type ContrastActions } from './SenseContrastBox';
import { MarkableSenses, type SenseMarking, PicturedSenses } from './SenseMarks';

type Block = RenderedSide['blocks'][number];

/** A note field's text with its bold, italic and underline drawn, as the note editor's preview shows it. */
function FormattedText({ html, style }: { html: string; style: React.ComponentProps<typeof Text>['style'] }) {
  return (
    <Text style={style}>
      {formattedRuns(html).map((r, i) => (
        <Text key={i} style={{ fontWeight: r.bold ? '700' : undefined, fontStyle: r.italic ? 'italic' : undefined, textDecorationLine: r.underline ? 'underline' : undefined }}>{r.text}</Text>
      ))}
    </Text>
  );
}
type Item = { b: Block; i: number };

/** Chao tone letters (˥˩), which the bundled app fonts lack: a line with them is drawn in the system font, whose face has them, instead of whatever iOS substitutes. */
const TONE_LETTERS = /[˥-˩]/;

/** The noun prompt's form names that its own blank already says ("a ___", "the ___", "___s"), so the line shows only the blank. */
const NAMED_BY_BLANK = new Set(['Article', 'Indefinite', 'Definite', 'Plural']);

const isExample = (b: Block) => b.role === 'example' || b.role === 'exampleRomanized' || b.role === 'exampleTranslation';

/** A hint button's name and icon: an example's two lines are named by their role, the word's own by its tap label without "Show" (Transliteration). */
function hintButton(b: Block): { label: string; icon: SFSymbol } {
  if (b.role === 'exampleRomanized' || b.role === 'heardRomanized') return { label: 'Romanization', icon: 'textformat' };
  if (b.role === 'exampleTranslation') return { label: 'Translation', icon: 'globe' };
  // A meaning waiting behind its picture, on a reverse card's front (the Icon field, cards.ts).
  if (b.tapLabel === SHOW_MEANING) return { label: 'Meaning', icon: 'globe' };
  const word = (b.tapLabel ?? '').replace(/^Show /, '');
  const label = word.charAt(0).toUpperCase() + word.slice(1);
  // A Japanese reading is kana, so its button shows a kana character; a Latin transliteration keeps "Aa".
  if (b.role === 'reading') return { label, icon: 'character.ja' };
  return { label, icon: b.role === 'transliteration' ? 'textformat' : 'waveform' };
}

const genderColor =(c: Colors, g: Gender) => (g === 'm' ? c.genderM : g === 'f' ? c.genderF : c.genderN);

/** The gender chip's mark: a square for masculine, a circle for feminine, a triangle for neuter, so the gender doesn't rest on color alone. */
function GenderMark({ gender, c }: { gender: Gender; c: Colors }) {
  const color = genderColor(c, gender);
  if (gender === 'n') return <View style={{ width: 0, height: 0, borderLeftWidth: 5, borderRightWidth: 5, borderBottomWidth: 9, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderBottomColor: color }} />;
  return <View style={{ width: 8, height: 8, borderRadius: gender === 'f' ? radius.pill : 1.5, backgroundColor: color }} />;
}

/** A Thai romanization with each syllable colored by its tone; mid tone keeps the text's own color. The tone marks stay, so color is never the only signal. */
function ToneSpans({ text, c }: { text: string; c: Colors }) {
  return <>{toneSpans(text).map((s, k) => (s.tone ? <Text key={k} style={{ color: toneColor(c, s.tone) }}>{s.text}</Text> : s.text))}</>;
}

/**
 * A word with its leading article (der, la, ο) in its gender's color, when the note names a gender and the word has one;
 * a Thai word with each syllable's first consonant in its class's color (Reading the script's), given `classes`.
 */
/**
 * A noun's other forms under the word (the definite and the plural, the genitive), smaller than the word:
 * what each shares with it is dimmed, so only the ending that changes stands out. The tone mark goes
 * after the last form, where it was on the word's line.
 */
function FormsLine({ word, forms, toneMark, c }: { word: string; forms: string[]; toneMark?: string; c: Colors }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline', columnGap: space.s, marginTop: space.xs }}>
      {forms.map((f, k) => {
        const s = splitForm(word, f);
        return (
          <React.Fragment key={k}>
            {k > 0 ? <Text style={{ ...type.body, color: c.textDim }}>·</Text> : null}
            <Text style={{ ...type.body, color: c.text, textAlign: 'center' }}>
              {s.lead}<Text style={{ color: s.stem ? c.textDim : c.text }}>{s.stem}</Text><Text style={{ fontWeight: s.stem ? '600' : '400' }}>{s.ending}</Text>
              {k === forms.length - 1 && toneMark ? <Text style={{ color: c.accentInk }}>{toneMark}</Text> : null}
            </Text>
          </React.Fragment>
        );
      })}
    </View>
  );
}

function EntryText({ text, gender, classes, stress, c }: { text: string; gender?: Gender; classes?: ClassSpan[]; stress?: Segment[]; c: Colors }) {
  if (classes) return <>{classes.map((s, k) => (s.cls ? <Text key={k} style={{ color: CLASS_COLORS[s.cls] }}>{s.text}</Text> : s.text))}</>;
  if (stress) return <StressText segments={stress} c={c} />;
  const split = gender ? leadingArticle(text) : null;
  if (!gender || !split) return <>{text}</>;
  return <><Text style={{ color: genderColor(c, gender) }}>{split.article}</Text>{split.rest}</>;
}

/**
 * A chip's colors (the aspect chip is `AspectChip`): the Register chip by kind (register.ts), red for a
 * word that can offend, a dashed outline for a dated or bookish one, the accent for a casual one.
 */
function chipLook(c: Colors, b: Block, chip: string): { fill: string; ink: string; edge?: string } {
  const look = b.register && chip === b.register ? registerLook(chip) : undefined;
  if (look === 'warning') return { fill: c.dangerFill, ink: c.danger };
  if (look === 'muted') return { fill: 'transparent', ink: c.textSecondary, edge: c.controlEdge };
  if (look === 'casual') return { fill: c.accentFill, ink: c.accentInk };
  return { fill: c.fill, ink: c.textSecondary };
}

/** A word with its stressed vowel in the accent; the acute mark stays on it, so color isn't the only signal. */
function StressText({ segments, c }: { segments: Segment[]; c: Colors }) {
  return <>{segments.map((s, k) => (s.marked ? <Text key={k} style={{ color: c.accentInk }}>{s.text}</Text> : s.text))}</>;
}

/** The gloss that splits a card's headword into the words it is made of, if the server has answered for it. */
const headwordGloss = (gloss: SentenceGloss[] | null | undefined, text: string) => gloss?.find((g) => g.parts && g.words.map((w) => w.text).join('') === text);

/** Text with its marked segments picked out, as a card's word is in its example sentence. */
function MarkedText({ text, segments, style, c, tones }: { text: string; segments?: Segment[]; style: TextStyle; c: Colors; tones?: boolean }) {
  const plain = (t: string) => (tones ? <ToneSpans text={t} c={c} /> : t);
  return (
    <Text style={style}>
      {(segments ?? [{ text, marked: false }]).map((s, k) => (
        s.marked
          ? <Text key={k} style={{ color: c.accentInk, backgroundColor: c.accentFill, fontWeight: '600' }}>{plain(s.text)}</Text>
          : <React.Fragment key={k}>{plain(s.text)}</React.Fragment>
      ))}
    </Text>
  );
}

/**
 * One side of a natively rendered card: the word or question large and centered, the details
 * under it in smaller text with their labels. On the back, the tags are chips, the word's grammar
 * is a box of its forms, each under its name, an example sentence's lines sit close together with the word highlighted,
 * and a note, mnemonic, kanji or etymology is set off in a box under its label, laid out like the Example's.
 * `showHints` shows the lines Anki hides behind a tap (romanization, translation) without one.
 * With `gloss` (each example sentence's words from Read & Listen's server), an example sentence's words can
 * be tapped for their meanings (CardSentence).
 * With `speakSentence`, the Example heading has a speaker button that reads the sentence aloud.
 * With `furigana` (once the answer shows), a Japanese word is drawn with `wordRuns`, its reading over
 * its kanji, and the sentence's words with theirs; the "Show reading" line goes, as it says the same.
 * A listening card that played a sentence shows it first, centered, with what it means (`heard`; reader/heardSentence.ts).
 * With `contrast`, the "not this word" box under the Sense has its Add, remove and open (SenseContrastBox).
 */
export function Side({ side, which, revealed, genderCue, showHints, openWordReading, thaiSize = DEFAULT_THAI_TEXT_SIZE, gloss, speakSentence, speechLang, furigana, wordRuns, onEditField, onEditing, contrast, senseMarking, markWord }: {
  side: RenderedSide; which: 'front' | 'back';
  /** Whether the answer is showing, given on the front: its word then takes the colors kept for the answer (a Thai word's consonant classes). */
  revealed?: boolean;
  /** The setting that underlines a noun's English prompt in its gender's color (`genderCue` on the block; Settings, Decks and cards). */
  genderCue?: boolean;
  showHints: boolean;
  /** Given on the back: the word's reading and pronunciation show without a tap, though the rest of the hints (an example's romanization and translation) still wait for one (`showAnswerReading`). */
  openWordReading?: boolean;
  thaiSize?: ThaiTextSize; gloss?: SentenceGloss[] | null;
  /** `fromSource`: the "From" box's line, which plays its clip where the note has one (`RenderedCard.sourceAudioFile`). */
  speakSentence?: (text: string, fromSource?: boolean) => void;
  /** The card's language, so Japanese text takes Japanese's face (script.ts). */
  speechLang?: string;
  /** The furigana setting, given once the answer shows (furigana.ts). */
  furigana?: FuriganaSetting;
  /** The card's word as runs with their readings (`cardWordRuns`), or null to draw it as before. */
  wordRuns?: Run[] | null;
  /** Given on the back: Mnemonic and Notes get an edit icon that edits them in place, saving the note through this. */
  onEditField?: (field: FieldName, text: string) => Promise<void>;
  /** Whether one of those boxes is open (the card holds off swipe-to-rate while it is). */
  onEditing?: (editing: boolean) => void;
  /** Given on the back in Review: what the "not this word" box's rows do (useSenseContrast). */
  contrast?: ContrastActions;
  /** Given on the back in Review: a numbered Meaning's senses can be tapped as missed (useSenseMarks). */
  senseMarking?: SenseMarking;
  /** Given for the side that shows the card's word, so Review can pin it once it scrolls away (PinnedWord.tsx). */
  markWord?: CardJump;
}) {
  const c = useTheme();
  const quiet = useQuietPlay();
  const thai = thaiTextStyle(thaiSize);
  const font = useFont();
  const ja = (text: string) => japaneseFont(text, speechLang, font);
  // The card's IPA opens what its symbols mean, in a language with a guide (IpaPill.tsx).
  const ipaLanguage = ipaLanguageFor(speechLang);
  // Blocks with a tapLabel (Anki's {{hint:Field}}) stay hidden until tapped; each Side is keyed by card,
  // so what was tapped open is closed again on the next card.
  const [shownHints, setShownHints] = useState<ReadonlySet<number>>(new Set());

  // Consecutive lines of one example sentence are laid out together; every other block is its own group.
  // The hidden lines that follow one another outside an example (transliteration, pronunciation, reading) share
  // one row of icon buttons, which comes ahead of the run; `bars` holds those groups. Each line keeps its own group
  // after it, drawn only while it is open.
  // Furigana over the word already shows the reading, so the reading line with its pitch accent drawn needs no tap.
  const furiganaShown = !!furigana && !!wordRuns;
  const behindTap = (b: Block) => !!b.tapLabel && !(b.role === 'reading' && furiganaShown) && !(openWordReading && (b.role === 'reading' || b.role === 'pronunciation'));
  const { groups, bars } = useMemo(() => {
    const out: Item[][] = [];
    const bars = new Set<Item[]>();
    let bar: Item[] | null = null;
    side.blocks.forEach((b, i) => {
      // Furigana over the word says what the reading line would, unless the line shows the pitch accent too.
      if (b.role === 'reading' && furiganaShown && !b.pitch) return;
      // The question's own line is not repeated above the answer.
      if (b.askOnly && revealed) return;
      const last = out[out.length - 1];
      // A note's second example starts its own box.
      if (isExample(b) && last && isExample(last[0].b) && !(b.role === 'example' && last.some((it) => it.b.role === 'example'))) { last.push({ b, i }); return; }
      if (behindTap(b) && !isExample(b) && (!showHints || b.tapOnly)) {
        if (!bar) { bar = []; bars.add(bar); out.push(bar); }
        bar.push({ b, i });
      } else bar = null;
      out.push([{ b, i }]);
    });
    return { groups: out, bars };
  }, [side.blocks, furiganaShown, showHints, revealed, openWordReading]); // eslint-disable-line react-hooks/exhaustive-deps

  // The card's word, as large as fits on one line on the card table (headwordSize.ts), with whatever is set beside it: an article, a count, a tone mark.
  const { width, fontScale } = useWindowDimensions();
  const grow = useCardTextScale() * fontScale;
  const wordRoom = Math.min(width - 2 * (space.l + space.xl), READABLE_WIDTH - 2 * space.xl);
  const wordLine = (b: Block) => `${b.prefix ? `${b.prefix} ` : ''}${b.text}${b.extras ?? ''}${b.toneMark ?? ''}`;
  const wordType = (b: Block) => (c.cards
    ? { ...type.cardFront, fontSize: headwordSize(wordLine(b), wordRoom, grow, type.cardFront.fontSize) }
    : type.cardFront);
  // The estimate can run narrow in a wide font, so iOS measures the word and shrinks it before it would break.
  const wordFit = (b: Block) => (b.role !== 'meaning' && keptOnOneLine(wordLine(b), wordRoom, grow, type.cardFront.fontSize)
    ? { numberOfLines: 1, adjustsFontSizeToFit: true, minimumFontScale: ONE_LINE_MIN_SCALE }
    : null);

  // A block that shows a whole note field, with its edit icon when the card lets it be edited.
  const editable = (b: Block, node: React.ReactElement) => (b.field && onEditField
    ? <EditableField key={node.key} label={b.label ?? b.field} text={b.html ? fieldToEditText(b.html) : b.text} onSave={(text) => onEditField(b.field!, text)} onEditing={onEditing}>{node}</EditableField>
    : node);

  // An editable block's box leaves room at its right for the edit icon.
  const editRoom = (b: Block) => (b.field && onEditField ? { paddingRight: EDIT_ICON_ROOM } : null);

  // A hint button opens its line and closes it again.
  const toggle = (i: number) => { haptic.select(); setShownHints((prev) => { const next = new Set(prev); if (!next.delete(i)) next.add(i); return next; }); };

  // Hidden lines are round icon buttons: under the word (transliteration, pronunciation, reading), or at the left of an
  // example's box under its sentence (romanization, translation). A button highlights while its line is open, a second
  // tap closes it, and its name stays as the accessibility label.
  // The word's own row takes its chips as well, where they fit, so the two aren't a line each.
  const hintIcons = (items: Item[], inExample = false, beside?: React.ReactNode) => (
    <View key="icons" style={inExample ? { flexDirection: 'row', gap: space.m, paddingHorizontal: space.m, paddingTop: space.xs, paddingBottom: space.m } : { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: space.m, rowGap: space.s }}>
      {items.map((it) => {
        const on = shownHints.has(it.i);
        const { label, icon } = hintButton(it.b);
        return (
          <Tappable
            key={it.i}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={label}
            onPress={() => toggle(it.i)}
            style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? c.accentFill : inExample ? c.surface : c.fill }}
          >
            <Icon name={icon} size={20} color={c.accentInk} />
          </Tappable>
        );
      })}
      {beside}
    </View>
  );

  // The word's tags as small pills: its part of speech, gender, register.
  const chipRow = (b: Block, i: number) => (
    <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.xs + 2 }}>
      {(b.chips ?? []).map((chip) => {
        const look = chipLook(c, b, chip);
        if (b.toneChip && chip === b.toneChip) return <NorwegianToneChip key={chip} chip={chip} />;
        if (b.aspect && chip === b.aspect) return <AspectChip key={chip} aspect={b.aspect} />;
        return (
          // Every chip has the same hairline edge, clear unless it marks something, so none is a different size.
          <View key={chip} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, backgroundColor: look.fill, borderWidth: hairline, borderColor: look.edge ?? 'transparent', borderStyle: look.edge ? 'dashed' : 'solid', borderRadius: radius.pill, paddingHorizontal: space.m - 1, paddingVertical: space.xs }}>
            {b.gender && chip === GENDER_WORDS[b.gender] ? <GenderMark gender={b.gender} c={c} /> : null}
            <Text style={{ ...type.footnote, color: look.ink }}>{chip}</Text>
          </View>
        );
      })}
    </View>
  );
  // The row of hint buttons the chips go in: the last one ahead of them, when there is one.
  const chipsAt = groups.findIndex(([first]) => first.b.role === 'chips');
  const chipBar = groups.slice(0, Math.max(0, chipsAt)).filter((g) => bars.has(g)).pop();

  // The word: the side's first headline that isn't its meaning.
  const wordBlock = markWord ? side.blocks.find((b) => b.emphasis && b.role !== 'meaning') : undefined;

  const line = ({ b, i }: Item) => {
    if (b.role === 'example' || b.role === 'heard') {
      const center = b.role === 'heard';
      const plain = hasCyrillic(b.text) ? { fontSize: 19, lineHeight: 28 } : { fontSize: type.title.fontSize, lineHeight: 34 };
      const style = { ...(hasThai(b.text) ? thai : plain), ...ja(b.text), color: center ? c.text : c.textBody, ...(center ? { textAlign: 'center' as const } : null) };
      const sentenceGloss = gloss?.find((g) => !g.parts && g.words.map((w) => w.text).join('') === b.text);
      if (sentenceGloss) return <CardSentence key={i} gloss={sentenceGloss} segments={b.segments} style={style} furigana={furigana} center={center} />;
      return <MarkedText key={i} text={b.text} segments={b.segments} c={c} style={style} />;
    }
    // The romanization is a small italic pronunciation guide, so it reads differently from the word's transliteration above and from the translation.
    if (b.role === 'exampleRomanized') {
      return <MarkedText key={i} text={b.text} segments={b.segments} c={c} tones={b.tones} style={{ ...type.subhead, lineHeight: 21, color: c.textSecondary, fontStyle: 'italic' }} />;
    }
    if (b.role === 'exampleTranslation') {
      return <MarkedText key={i} text={b.text} segments={b.segments} c={c} tones={b.tones} style={{ ...type.subhead, lineHeight: 21, color: c.textSecondary }} />;
    }
    return null;
  };

  // The shown translation is its own labeled row, so one that reads like a question isn't taken for a prompt.
  const translationRow = (it: Item) => (
    <View key={it.i} style={{ paddingHorizontal: space.m, paddingBottom: space.m }}>
      <TranslationRow literal={it.b.literal}>{line(it)}</TranslationRow>
    </View>
  );

  return (
    <View style={{ gap: space.l }}>
      {groups.map((group) => {
        const first = group[0];
        const hidden = (it: Item) => behindTap(it.b) && (!showHints || !!it.b.tapOnly) && !shownHints.has(it.i);

        if (isExample(first.b)) {
          const sentenceBlock = group.find((it) => it.b.role === 'example')?.b;
          const sentence = sentenceBlock?.text;
          const buttons = showHints ? [] : group.filter((it) => !!it.b.tapLabel);
          const opened = group.filter((it) => it.b.role !== 'example' && (!it.b.tapLabel || showHints || shownHints.has(it.i)));
          return (
            <View key={first.i} style={{ gap: space.xs }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                {sentenceBlock?.source !== undefined ? (
                  <Text style={{ ...type.overline, color: c.accent }}>
                    From{sentenceBlock.source ? <Text style={{ color: c.textDim, textTransform: 'none' }}>{`  ${sentenceBlock.source}`}</Text> : null}
                  </Text>
                ) : (
                  <Text style={{ ...type.overline, color: c.accent }}>
                    Example{sentenceBlock?.tag ? <Text style={{ color: c.textDim }}>{`  ${sentenceBlock.tag}`}</Text> : null}
                  </Text>
                )}
                {sentence && speakSentence ? (
                  <Tappable
                    accessibilityRole="button"
                    accessibilityLabel={quiet ? QUIET_PLAY_LABEL : sentenceBlock?.source !== undefined ? 'Play the line' : 'Read the example sentence aloud'}
                    onPress={quiet ?? (() => { haptic.tap(); speakSentence(sentence, sentenceBlock?.source !== undefined); })}
                    hitSlop={(MIN_TAP - 18) / 2}
                    scaleTo={0.9}
                  >
                    <Icon name={quiet ? QUIET_ICON : 'speaker.wave.2.fill'} size={18} color={quiet ? c.textSecondary : c.accent} />
                  </Tappable>
                ) : null}
              </View>
              <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, overflow: 'hidden' }}>
                {group.filter((it) => it.b.role === 'example').map((it) => (
                  <View key={it.i} style={{ padding: space.m, paddingBottom: buttons.length ? space.s : space.m }}>{line(it)}</View>))}
                {buttons.length ? hintIcons(buttons, true) : null}
                {opened.map((it) => (it.b.role === 'exampleTranslation' ? translationRow(it)
                  : <View key={it.i} style={{ padding: space.m, paddingTop: buttons.length ? space.s : 0, paddingBottom: space.s }}>{line(it)}</View>))}
              </View>
            </View>
          );
        }
        if (bars.has(group)) {
          return hintIcons(group, false, group === chipBar ? chipRow(groups[chipsAt][0].b, groups[chipsAt][0].i) : undefined);
        }
        // A closed line shows through its button in the row above.
        if (hidden(first)) return null;

        const { b, i } = first;
        // A noun's English prompt underlined in its gender's color, when the learner turned that on.
        const cue = genderCue && b.genderCue ? { textDecorationLine: 'underline' as const, textDecorationColor: genderColor(c, b.genderCue) } : null;
        if (b.role === 'pronunciation' && ipaLanguage && !b.text.includes('\n')) return <IpaPill key={i} ipa={b.text} language={ipaLanguage} />;
        if (b.role === 'reading' && b.pitch) return <PitchReading key={i} pitch={b.pitch} label={b.text} style={ja(b.pitch.reading)} />;
        if (b.role === 'chips') return chipBar ? null : chipRow(b, i);
        if (b.role === 'counting') {
          return (
            <View key={i} style={{ gap: space.xs }}>
              {b.label ? <Text style={{ ...type.overline, color: c.accent }}>{b.label}</Text> : null}
              <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m, gap: space.xs }}>
                {(b.rows ?? []).map((r) => {
                  const cut = r.value.length - r.label.length;
                  return (
                    <Text key={r.label} style={{ ...thai, color: c.text }}>
                      {r.value.slice(0, cut)}
                      <Text style={{ color: c.accent, fontWeight: '600' }}>{r.label}</Text>
                    </Text>
                  );
                })}
                {(b.rows ?? []).some((r) => r.itself) ? <Text style={{ ...type.subhead, color: c.textSecondary, lineHeight: 21 }}>{COUNTS_ITSELF}</Text> : null}
                {(b.rows ?? []).filter((r) => r.counts).map((r) => (
                  <Text key={`${r.label}-counts`} style={{ ...type.subhead, color: c.textSecondary, lineHeight: 21 }}>
                    <Text style={{ ...thai, fontSize: type.subhead.fontSize, lineHeight: 21, color: c.text }}>{r.label}</Text>
                    {` (${r.counts?.roman}) counts ${r.counts?.what}.`}
                  </Text>
                ))}
              </View>
            </View>
          );
        }
        if (b.role === 'grammar') {
          const cells = b.cells ?? [];
          return (
            <View key={i} style={{ gap: space.xs }}>
              {b.label ? <Text style={{ ...type.overline, color: c.accent }}>{b.label}</Text> : null}
              <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m, gap: space.s + 2 }}>
                {b.pattern ? <Text style={{ ...type.subhead, color: c.textBody, lineHeight: 21 }}>{b.pattern}</Text> : null}
                {b.pattern && cells.length ? <View style={{ height: hairline, backgroundColor: c.border }} /> : null}
                {cells.length ? (
                  // Two forms to a row; what the word takes, and a line with no label, run the box's width.
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: space.s + 2 }}>
                    {cells.map((cell, k) => (
                      <View key={`${cell.label}-${k}`} style={{ width: cell.wide ? '100%' : '50%', paddingRight: space.m }}>
                        <Text style={{ ...type.footnote, color: c.textTertiary }}>{cell.label}</Text>
                        <Text style={{ ...(hasThai(cell.value) ? thai : { ...type.body, lineHeight: 24 }), ...ja(cell.value), color: cell.aspect ? aspectColor(c, cell.aspect) : c.text }}>
                          {(cell.segments ?? [{ text: cell.value, marked: false }]).map((s, n) => (
                            // The letters where the form leaves the word: in the accent, with its weight, so color isn't the only signal.
                            // An aspect partner is all in its aspect's color, so there the weight alone picks them out.
                            s.marked ? <Text key={n} style={{ color: cell.aspect ? undefined : c.accentInk, fontWeight: '600' }}>{s.text}</Text> : <React.Fragment key={n}>{s.text}</React.Fragment>
                          ))}
                        </Text>
                        {cell.detail ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{cell.detail}</Text> : null}
                      </View>
                    ))}
                  </View>
                ) : null}
                {b.table ? (
                  <>
                    {b.pattern || cells.length ? <View style={{ height: hairline, backgroundColor: c.border }} /> : null}
                    <TableRow {...b.table} speechLang={speechLang} />
                  </>
                ) : null}
              </View>
            </View>
          );
        }
        if (b.senses && b.pictures) {
          return <PicturedSenses key={i} senses={b.senses} pictures={b.pictures} marking={which === 'back' ? senseMarking : undefined} readings={b.senseReadings} readingStyle={ja} />;
        }
        if (b.senses && senseMarking && which === 'back') {
          return <MarkableSenses key={i} senses={b.senses} marking={senseMarking} readings={b.senseReadings} readingStyle={ja} size={b.role === 'gloss' ? { fontSize: type.title.fontSize, lineHeight: 28 } : type.reading} />;
        }
        if (b.role === 'gloss') {
          // The Meaning is what an audio card asks for, so it is the brightest text on the back; only the Sense under it is grey.
          return (
            <Text key={i} style={{ ...type.title, fontWeight: '400', lineHeight: 28, color: c.text, textAlign: 'center' }}>
              {b.text}
            </Text>
          );
        }
        if (b.role === 'asks' && b.rows) {
          // What to give besides the word: one quiet line of blanks at body size, set apart by space alone, so the
          // meaning stays the headline. A form's name shows only where its blank doesn't already say it ("of ___").
          return (
            <View key={i} accessible accessibilityLabel={b.rows.map((r) => `${r.label}: ${r.value.replace(/___/g, 'blank')}`).join('. ')} style={{ alignSelf: 'center', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: space.l + space.xs, rowGap: space.xs }}>
              {b.rows.map((r) => (
                <View key={r.label} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }}>
                  {NAMED_BY_BLANK.has(r.label) ? null : <Text style={{ ...type.overline, color: c.textDim }}>{r.label}</Text>}
                  <Text style={{ ...type.body, color: c.textBody }}>{r.value}</Text>
                </View>
              ))}
            </View>
          );
        }
        if (b.role === 'aspect' && b.aspect) {
          // A small pill above the meaning, in the aspect's color, its name in words. A colored card edge and a large
          // icon were turned down as too much (the owner's choice, 29 December 2026).
          return (
            <View key={i} style={{ alignSelf: 'center', backgroundColor: aspectFill(c, b.aspect), borderRadius: radius.pill, ...smooth, paddingHorizontal: space.m - 1, paddingVertical: space.xs }}>
              <Text style={{ ...type.footnote, fontWeight: '700', color: aspectColor(c, b.aspect) }}>{b.text}</Text>
            </View>
          );
        }
        if (b.role === 'wanted') {
          // A hint, not a headline: a small pill under the meaning, "Not" set apart from the words it names.
          const names = b.text.startsWith(NOT_PREFIX);
          const words = names ? b.text.slice(NOT_PREFIX.length) : b.text;
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: space.s - 2, backgroundColor: c.fill, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: space.xs }}>
              {names ? <Text style={{ ...type.overline, fontSize: 11, color: c.textDim }}>Not</Text> : null}
              <Text style={{ ...(hasThai(words) ? { ...thai, fontSize: 16, lineHeight: 24 } : { ...type.footnote, lineHeight: 18 }), ...ja(words), color: c.textBody }}>{words}</Text>
            </View>
          );
        }
        if (b.role === 'falseFriend') {
          return (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'center', gap: space.xs + 2, backgroundColor: c.warningFill, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: space.xs }}>
              <Icon name="exclamationmark.triangle.fill" size={12} color={c.warningInk} />
              <Text style={{ ...type.footnote, lineHeight: 18, fontWeight: '600', color: c.warningInk }}>{b.text}</Text>
            </View>
          );
        }
        if (b.role === 'answerPill') {
          // A skill card's answer, large: the tint is the color's own (a Thai consonant's class), else the accent's.
          const tint = b.color && /^#[0-9a-f]{6}$/i.test(b.color) ? `rgba(${[1, 3, 5].map((k) => parseInt(b.color!.slice(k, k + 2), 16)).join(',')},0.18)` : undefined;
          return (
            <View key={i} style={{ alignSelf: 'center', backgroundColor: tint ?? c.accentFill, borderRadius: radius.pill, paddingHorizontal: space.xl - space.xs, paddingVertical: space.s - 1 }}>
              <Text accessibilityRole="header" style={{ ...type.title, fontWeight: '700', color: tint ? b.color : c.accentInk }}>{b.text}</Text>
            </View>
          );
        }
        if (b.role === 'takes') {
          // What the word takes, at a glance under the word: a pill like the wanted line's, "Takes" set apart from what it names.
          return (
            <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', alignSelf: 'center', justifyContent: 'center', columnGap: space.s - 2, backgroundColor: c.accentFill, borderRadius: radius.pill, paddingHorizontal: space.m, paddingVertical: space.xs }}>
              <Text style={{ ...type.overline, fontSize: 11, color: c.accentInk }}>Takes</Text>
              <Text style={{ ...type.footnote, lineHeight: 18, fontWeight: '600', color: c.accentInk }}>{b.text}</Text>
              {b.detail ? <Text style={{ ...type.footnote, lineHeight: 18, ...ja(b.detail), color: c.textSecondary }}>{b.detail}</Text> : null}
            </View>
          );
        }
        // A listening card that played a sentence (reader/heardSentence.ts): what it asked, then the sentence and what it meant.
        if (b.role === 'heard') return line(first);
        if (b.role === 'heardMeaning') return <Text key={i} style={{ ...type.body, lineHeight: 24, color: c.textSecondary, textAlign: 'center', marginTop: -space.s }}>{b.text}</Text>;
        if (b.role === 'heardRomanized') return <View key={i} style={{ alignItems: 'center' }}>{line({ b: { ...b, role: 'exampleRomanized' }, i })}</View>;
        if (b.role === 'ask') return <Text key={i} style={{ ...type.body, lineHeight: 24, color: c.text, textAlign: 'center' }}>{b.text}</Text>;
        if (b.role === 'rate') return <Text key={i} style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center', marginTop: -space.s }}>{b.text}</Text>;
        if (b.role === 'sense') {
          return (
            <Text key={i} style={{ ...type.subhead, lineHeight: 21, color: c.textSecondary, textAlign: 'center', marginTop: -space.s }}>
              {b.text}
            </Text>
          );
        }
        if (b.role === 'picture' && b.pictures) {
          const size = b.pictures.length > 1 ? 'several' : which === 'back' ? 'answer' : 'front';
          return (
            <View key={i} style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: space.m }}>
              {b.pictures.map((picture, k) => <NoteIcon key={k} picture={picture} size={size} label={b.text} />)}
            </View>
          );
        }
        if (b.role === 'soundAlikes') {
          return (
            <View key={i} style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m, gap: space.s, alignItems: 'center' }}>
              <Text style={{ ...type.overline, color: c.accent }}>Sounds the same as</Text>
              {(b.rows ?? []).map((r) => (
                <View key={r.label} style={{ alignItems: 'center' }}>
                  <Text style={{ ...(hasThai(r.label) ? thai : type.title), ...ja(r.label), color: c.text, textAlign: 'center' }}>{r.label}</Text>
                  <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{r.value}</Text>
                </View>
              ))}
            </View>
          );
        }
        if (b.role === 'contrast') {
          return <SenseContrastBox key={i} pairs={b.rows ?? []} actions={contrast} thaiSize={thaiSize} />;
        }
        if (b.role === 'note') {
          return editable(b, (
            <View key={i} style={{ gap: space.xs }}>
              {b.label ? <Text style={{ ...type.overline, color: c.accent }}>{b.label}</Text> : null}
              <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m, ...editRoom(b) }}>
                {b.html ? <FormattedText html={b.html} style={{ ...(hasThai(b.text) ? thai : type.subhead), color: c.textBody, lineHeight: 21 }} />
                  : <Text style={{ ...type.subhead, color: c.textBody, lineHeight: 21 }}>{b.text}</Text>}
              </View>
            </View>
          ));
        }
        // A labeled detail (Mnemonic, Kanji or Hanzi, Etymology) is boxed under its label like a note and the example.
        const boxed = !!b.label && !b.emphasis && !b.icon;
        const word = wordType(b);
        const drawn = (
          <View key={i} style={{ gap: space.xs }}>
            {b.label ? <Text style={{ ...type.overline, color: c.accent }}>{b.label}</Text> : null}
            <View style={boxed ? { backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m, ...editRoom(b) } : b.icon ? { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s } : undefined}>
              {b.icon ? <Icon name={b.icon} size={28} color={c.text} /> : null}
              {b.emphasis && b.reading && furigana && wordRuns ? (
                <Ruby runs={wordRuns} style={{ ...word, ...ja(b.text), color: c.text }} rubyColor={c.textSecondary} center />
              ) : b.emphasis && which === 'back' && headwordGloss(gloss, b.text) ? (
                // A compound's parts, each tapped for its meaning as an example sentence's words are (CardSentence).
                b.extras !== undefined || b.forms ? (
                  // A noun's answer: the article, and a count after the word (nounAnswer.ts) on the compound's line.
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'baseline' }}>
                    {b.prefix ? <Text style={{ ...withThaiLineHeight(word, b.text), color: b.extrasCounted ? c.accentInk : b.gender ? genderColor(c, b.gender) : c.textTertiary, fontWeight: b.extrasCounted ? '400' : '600' }}>{b.prefix}{b.extrasCounted ? '' : ' '}</Text> : null}
                    <CardSentence gloss={headwordGloss(gloss, b.text)!} style={{ ...withThaiLineHeight(word, b.text), color: c.text }} classes={b.classes} />
                    {b.extras ? <Text style={{ ...withThaiLineHeight(word, b.text), fontWeight: '400', color: b.extrasCounted ? c.accentInk : c.text }}>{b.extras}</Text> : null}
                  </View>
                ) : <CardSentence gloss={headwordGloss(gloss, b.text)!} style={{ ...withThaiLineHeight(word, b.text), color: c.text }} center classes={b.classes} />
              ) : b.emphasis ? (
                <Text {...wordFit(b)} style={{ ...withThaiLineHeight(b.role === 'meaning' ? { ...type.reading, fontWeight: '400' as const } : word, b.text), ...ja(b.text), color: c.text, textAlign: 'center', ...cue }}>
                  {b.prefix ? <Text style={{ color: b.extrasCounted ? c.accentInk : b.gender ?? b.prefixGender ? genderColor(c, (b.gender ?? b.prefixGender)!) : c.textTertiary, fontWeight: b.gender ?? b.prefixGender ? '600' : '400' }}>{b.prefix}{!b.extrasCounted && withArticle(b.prefix, '').endsWith(' ') ? ' ' : ''}</Text> : null}
                  <EntryText text={b.text} gender={b.gender} classes={which === 'back' || revealed ? b.classes : undefined} stress={b.stress} c={c} />
                  {/* A count after the word (nounAnswer.ts), lighter than the word itself. */}
                  {b.extras ? <Text style={{ fontWeight: '400', ...(b.extrasCounted ? { color: c.accentInk } : null) }}>{b.extras}</Text> : null}
                  {b.toneMark && !b.forms?.length && (which === 'back' || revealed) ? (
                    // "¹/²": the slash is set smaller so it doesn't tower over the superscript figures, and raised (a plain "/" sits on the baseline, under figures at the top of the line).
                    <Text style={{ color: c.accentInk }}>
                      {b.toneMark.split('/').map((part, k) => (k === 0 ? part : <Text key={k}>{' '}<View style={{ transform: [{ translateY: -10 * word.fontSize / type.cardFront.fontSize }] }}><Text style={{ fontSize: 18 * word.fontSize / type.cardFront.fontSize, lineHeight: 22 * word.fontSize / type.cardFront.fontSize, fontWeight: '400', color: c.accentInk }}>/</Text></View>{' '}{part}</Text>))}
                    </Text>
                  ) : null}
                </Text>
              ) : b.html ? (
                <FormattedText html={b.html} style={{ ...(hasThai(b.text) ? thai : type.subhead), color: c.textBody, lineHeight: 21 }} />
              ) : (
                // A field can hold Thai and its romanization on separate lines; the Thai lines get the
                // size of an example sentence, since Thai is hard to read at body size (the size is a setting).
                // A line with no label (pronunciation, transliteration, reading) is centered under the word,
                // as the headline is; a labeled one (Mnemonic) stays left-aligned under its label.
                <View style={{ gap: space.xs }}>
                  {b.text.split('\n').map((ln, k) => (hasThai(ln)
                    ? <Text key={k} style={{ ...thai, color: boxed ? c.textBody : c.text, textAlign: b.label ? undefined : 'center' }}>{ln}</Text>
                    // The word's transliteration is set larger and in the text color, apart from an example's small italic romanization.
                    : <Text key={k} style={{ ...(boxed ? { ...type.subhead, lineHeight: 21 } : b.role === 'transliteration' ? { ...type.title, fontWeight: '500', lineHeight: 28 } : { ...type.body, lineHeight: 24 }), ...ja(ln), ...(TONE_LETTERS.test(ln) ? { fontFamily: undefined } : null), color: boxed ? c.textBody : b.role === 'transliteration' ? c.text : c.textSecondary, textAlign: b.label ? undefined : 'center', ...cue }}>{b.tones ? <ToneSpans text={ln} c={c} /> : b.stress ? <StressText segments={b.stress} c={c} /> : ln}</Text>))}
                </View>
              )}
              {b.emphasis && b.forms?.length ? <FormsLine word={b.text} forms={b.forms} toneMark={b.toneMark && (which === 'back' || revealed) && !(which === 'back' && headwordGloss(gloss, b.text)) ? b.toneMark : undefined} c={c} /> : null}
            </View>
          </View>
        );
        return editable(b, b === wordBlock ? <WordTarget key={i} jump={markWord}>{drawn}</WordTarget> : drawn);
      })}
    </View>
  );
}
