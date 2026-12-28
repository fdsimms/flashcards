import React, { useState } from 'react';
import { Image, ScrollView, useWindowDimensions, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { JAPANESE_FONT } from '../core/script';
import { chooseTier, DIVIDER_GAP, fitShape, FRONT_PAD_X, frontGap, frontSize, JA_LINE, questionImageSize, questionSize, synonymsLine, TIER_LAYOUT, WELL_PAD_X, WELL_PAD_Y, wordReadingSize, type FitTier, type TierLayout } from '../wanikani/cardFit';
import { lowerGloss, mnemonicParts, mnemonicSections, otherMeaningsLine, primaryMeaning, READING_TYPE_NAMES, readingGroups, shownSentences, SUBJECT_TYPE_NAMES, type Part, type Subject, type SubjectType } from '../wanikani/subjects';
import { Block, useGhost } from './Ghost';
import { Icon, Tappable, Text, TextButton } from './kit';
import { CardsUnder, CardSurface } from './SwipeCard';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme, type Colors } from './theme';
import { READABLE_WIDTH } from '../core/wide';

/** Japanese on a card: the system's Japanese face, so kanji don't fall back to Chinese forms. */
const JA = { fontFamily: JAPANESE_FONT } as const;

/** The fill WaniKani's colors give a kind of subject: radicals blue, kanji pink, vocabulary purple. */
export function subjectColor(c: Colors, t: SubjectType): string {
  return t === 'radical' ? c.wkRadical : t === 'kanji' ? c.wkKanji : c.wkVocab;
}

/**
 * A radical with no character of its own, from WaniKani's picture, always on a subject color. A PNG
 * draws as an image tinted white; an SVG needs a WebView, and is inverted to white since WaniKani
 * draws it in black (an assumption from how its radicals look on wanikani.com; the files weren't checked).
 * A picture that fails to load is replaced by the subject's other format, when it has one.
 */
export function RadicalImage({ image, size, quiet = false }: { image: NonNullable<Subject['image']>; size: number; /** Draws nothing when the picture won't load, where there's no room to say so. */ quiet?: boolean }) {
  const c = useTheme();
  // Which step of the picture's formats has failed, for this picture: a new card's picture starts over.
  const [tried, setTried] = useState({ url: image.url, failures: 0 });
  const failures = tried.url === image.url ? tried.failures : 0;
  const failed = () => setTried({ url: image.url, failures: failures + 1 });
  const shown = failures === 0 ? image : failures === 1 ? image.fallback : undefined;
  if (!shown) return quiet ? null : <Text style={{ ...type.body, color: c.onWkSoft, textAlign: 'center' }}>Couldn't load this radical's picture.</Text>;
  // Labelled by what it is, not its meaning, which would give the answer away.
  if (!shown.svg) return <Image onError={failed} source={{ uri: shown.url }} style={{ width: size, height: size, tintColor: c.onWk }} accessibilityIgnoresInvertColors accessible accessibilityRole="image" accessibilityLabel="Radical picture" />;
  const html = `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body{margin:0;height:100%;background:transparent}img{width:100%;height:100%;object-fit:contain;filter:invert(1)}</style><img src="${shown.url.replace(/"/g, '&quot;')}">`;
  return (
    <View style={{ width: size, height: size }} pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel="Radical picture">
      <WebView onError={failed} onHttpError={failed} source={{ html }} originWhitelist={['*']} scrollEnabled={false} opaque={false} style={{ backgroundColor: 'transparent' }} />
    </View>
  );
}

/** The two labels at the card's top corners: the kind of item, and its level (or that it's a lesson's quiz). */
export type CornerLabels = readonly [string, string];

function Corners({ labels, layout: t }: { labels: CornerLabels; layout: TierLayout }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: space.m, paddingTop: t.padTop, paddingHorizontal: space.l + space.xs }}>
      {labels.map((label) => <Text key={label} style={{ ...type.subhead, fontWeight: '600', color: c.onWkSoft }}>{label}</Text>)}
    </View>
  );
}

/** What a card asks by: the characters, as large as fits on one line, or a radical's picture. `height` is the card's, for a question; null with an answer under it. */
function SubjectFront({ subject, tier, width, height }: { subject: Subject; tier: FitTier; width: number; height: number | null }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  if (subject.characters) {
    const size = height === null ? frontSize(subject.characters, tier, true, width, fontScale) : questionSize(subject.characters, tier, width, height, fontScale);
    return <Text accessibilityLanguage="ja-JP" style={{ ...JA, fontSize: size, lineHeight: size * JA_LINE, fontWeight: '500', color: c.onWk, textAlign: 'center' }}>{subject.characters}</Text>;
  }
  if (subject.image) return <View style={{ alignItems: 'center' }}><RadicalImage image={subject.image} size={height === null ? TIER_LAYOUT[tier].frontImage : questionImageSize(tier, height, fontScale)} /></View>;
  return <Text style={{ ...type.body, color: c.onWkSoft, textAlign: 'center' }}>No picture for this radical.</Text>;
}

/** How tall the band across a question card's foot is, for what floats over the card and has to clear it. */
export const BAND_HEIGHT = 46;

/**
 * What a question asks, as a band across the card's foot: light for the meaning, dark for the
 * reading (WaniKani's own cue), split in two when one question asks both.
 */
// zIndex keeps the band above the card's answer flash, which fills the whole card.
function QuestionBand({ kind }: { kind: 'meaning' | 'reading' | 'both' }) {
  const c = useTheme();
  const half = (k: 'meaning' | 'reading') => (
    <Block key={k} style={{ flex: 1, minHeight: BAND_HEIGHT, paddingHorizontal: space.m, paddingVertical: space.s, alignItems: 'center', justifyContent: 'center', backgroundColor: k === 'meaning' ? c.wkMeaningBand : c.wkReadingBand }}>
      <Text style={{ ...type.headline, fontWeight: '700', color: k === 'meaning' ? c.onWkMeaningBand : c.onWkReadingBand }}>{k === 'meaning' ? 'Meaning' : 'Reading'}</Text>
    </Block>
  );
  return (
    <View style={{ flexDirection: 'row', zIndex: 1 }} accessible accessibilityLabel={kind === 'both' ? 'Meaning and reading' : kind === 'meaning' ? 'Meaning' : 'Reading'}>
      {kind === 'both' ? [half('meaning'), half('reading')] : half(kind)}
    </View>
  );
}

function FieldLabel({ children }: { children: string }) {
  const c = useTheme();
  return <Text style={{ ...type.footnote, fontWeight: '600', color: c.onWkSoft, textAlign: 'center' }}>{children}</Text>;
}

/**
 * What a kanji or a word is made of (`madeOf`), as WaniKani's lessons open with: each part's
 * characters, or a radical's picture, over its meaning (beside it, in a short layout). A radical
 * with neither shows its name.
 */
function MadeOf({ parts, layout: t }: { parts: Part[]; layout: TierLayout }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: t.fieldGap }}>
      {t.captions ? <FieldLabel>Made up of</FieldLabel> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: t.partGap }}>
        {parts.map((p) => {
          const hasFace = !!(p.characters || p.image);
          return (
            <View
              key={p.id}
              accessible
              accessibilityLabel={`${SUBJECT_TYPE_NAMES[p.type]}${p.characters ? ` ${p.characters}` : ''}, ${p.meaning}`}
              style={{
                alignItems: 'center', justifyContent: 'center', borderRadius: radius.m, ...smooth, backgroundColor: subjectColor(c, p.type), borderWidth: 2, borderColor: c.wkLine,
                ...(t.inlineParts
                  ? { flexDirection: 'row', gap: 6, paddingHorizontal: 10, paddingVertical: space.xs }
                  : { minWidth: 72, minHeight: MIN_TAP, paddingHorizontal: space.m, paddingVertical: 6 }),
              }}
            >
              {p.characters ? (
                <Text accessibilityLanguage="ja-JP" style={{ ...JA, fontSize: t.partChar, lineHeight: t.partChar * JA_LINE, fontWeight: '500', color: c.onWk }}>{p.characters}</Text>
              ) : p.image ? (
                <RadicalImage image={p.image} size={t.inlineParts ? 22 : 26} />
              ) : null}
              <Text style={hasFace ? { ...type.footnote, color: c.onWkSoft } : { ...type.callout, fontWeight: '600', color: c.onWk }}>{p.meaning}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** A mnemonic with WaniKani's marked words in bold, on the subject's color (`onCard`) or on a surface. */
function Mnemonic({ title, markup, onCard }: { title: string; markup: string; onCard: boolean }) {
  const c = useTheme();
  const strong = onCard ? c.onWk : c.text;
  return (
    <View style={{ gap: space.xs, padding: space.m, borderRadius: radius.m, ...smooth, backgroundColor: onCard ? c.wkWell : c.fill }}>
      <Text style={{ ...type.footnote, fontWeight: '600', color: strong }}>{title}</Text>
      <Text style={{ ...type.subhead, color: onCard ? c.onWkSoft : c.textBody, lineHeight: 21 }}>
        {mnemonicParts(markup).map((p, i) => (
          p.mark
            ? <Text key={i} style={{ fontWeight: '600', color: strong, ...(p.mark === 'ja' || p.mark === 'reading' ? JA : {}) }}>{p.text}</Text>
            : <Text key={i}>{p.text}</Text>
        ))}
      </Text>
    </View>
  );
}

/** Example sentences, Japanese over English. */
function Sentences({ subject, showMeaning, showReading, onCard }: { subject: Subject; showMeaning: boolean; showReading: boolean; onCard: boolean }) {
  const c = useTheme();
  const sentences = shownSentences(subject, showMeaning, showReading);
  if (!sentences.length) return null;
  return (
    <View style={{ gap: space.m }}>
      {sentences.map((s, i) => (
        <View key={i} style={{ gap: 2 }}>
          <Text accessibilityLanguage="ja-JP" style={{ ...JA, ...type.callout, color: onCard ? c.onWk : c.text }}>{s.ja}</Text>
          <Text style={{ ...type.footnote, color: onCard ? c.onWkSoft : c.textSecondary }}>{s.en}</Text>
        </View>
      ))}
    </View>
  );
}

/** Whether a review's answer has mnemonics or sentences to open in `MnemonicsPanel`. */
export function hasMnemonicPanel(subject: Subject, showMeaning: boolean, showReading: boolean): boolean {
  return mnemonicSections(subject, showMeaning, showReading).length > 0 || shownSentences(subject, showMeaning, showReading).length > 0;
}

/**
 * A button drawn over the card: the subject's color under a darker well, so what scrolls behind it (a
 * lesson's mnemonics) doesn't show through. `size` is the circle; the tap target is never under 44.
 */
function ToolButton({ icon, label, size, fill, onPress }: { icon: React.ComponentProps<typeof Icon>['name']; label: string; size: number; fill: string; onPress: () => void }) {
  const c = useTheme();
  const target = Math.max(MIN_TAP, size);
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      scaleTo={0.9}
      style={{ width: target, height: target, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ borderRadius: radius.pill, backgroundColor: fill }}>
        <View style={{ width: size, height: size, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.wkWell }}>
          <Icon name={icon} size={size === PLAY ? 24 : 17} color={c.onWk} />
        </View>
      </View>
    </Tappable>
  );
}

/** Play's circle, and the smaller one every button is when the card is short. */
const PLAY = 54;
const SMALL_TOOL = 34;
const SHORT_WINDOW = 700;
/** The room the buttons take at the card's foot, left clear under its content. In a short card they sit beside the answer instead (`TierLayout.padX`). */
const TOOLS_ROOM = PLAY + space.m;

/** What a typed answer judged wrong can still become, as buttons above Play. `onSave` is only for a meaning, `onAskLater` only while the item can still go back in the pile. */
export type WrongActions = { typed: string; onCountRight: () => void; onSave?: () => void; onAskLater?: () => void };

/**
 * Mnemonics at the card's lower left and Play at its lower right, each absent when it has nothing to do
 * (no mnemonic, no recording). `compact` (the keyboard is up) draws both as small icons, so the answer keeps
 * the card's height. A wrong typed answer adds its options in a column up from Play (count it right, save it as a
 * meaning, ask later), so Play and Mnemonics stay put. Each has a
 * spoken label, since counting a typo as right is a decision made with the answer in front of you.
 */
function CardTools({ onPlay, onMnemonics, wrong, compact, fill }: { onPlay?: () => void; onMnemonics?: () => void; wrong?: WrongActions; compact: boolean; fill: string }) {
  const c = useTheme();
  const { height } = useWindowDimensions();
  if (!onPlay && !onMnemonics && !wrong) return null;
  const edge = compact ? space.xs : space.m;
  // Three icons in one column reach the corner label on the shortest phones (iPhone SE), so there Ask later goes over Mnemonics.
  const short = compact && height < SHORT_WINDOW;
  const askLater = wrong?.onAskLater ? <ToolButton size={SMALL_TOOL} fill={fill} icon="clock.arrow.circlepath" label="Ask later" onPress={wrong.onAskLater} /> : null;
  const small = { size: SMALL_TOOL, fill };
  return (
    <>
      {onMnemonics || (short && askLater) ? (
        <View style={{ position: 'absolute', left: edge, bottom: edge }}>
          {short ? askLater : null}
          {!onMnemonics ? null : compact ? <ToolButton {...small} icon="lightbulb" label="Show mnemonics" onPress={onMnemonics} /> : (
            <Tappable onPress={onMnemonics} accessibilityRole="button" accessibilityLabel="Show mnemonics" scaleTo={0.95} style={{ borderRadius: radius.pill, backgroundColor: fill }}>
              <View style={{ minHeight: MIN_TAP, flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, paddingLeft: space.m, paddingRight: space.l, borderRadius: radius.pill, backgroundColor: c.wkWell }}>
                <Icon name="lightbulb" size={18} color={c.onWk} />
                <Text style={{ ...type.subhead, fontWeight: '600', color: c.onWk }}>Mnemonics</Text>
              </View>
            </Tappable>
          )}
        </View>
      ) : null}
      <View pointerEvents="box-none" style={{ position: 'absolute', right: edge, bottom: edge, flexDirection: 'column-reverse', alignItems: 'center' }}>
        {onPlay ? <ToolButton size={compact ? SMALL_TOOL : PLAY} fill={fill} icon="speaker.wave.2.fill" label="Play the word" onPress={onPlay} /> : null}
        {wrong ? (
          <>
            <ToolButton {...small} icon="checkmark" label={wrong.typed ? `Count "${wrong.typed}" as right` : 'Count my answer as right'} onPress={wrong.onCountRight} />
            {wrong.onSave ? <ToolButton {...small} icon="bookmark" label={`Save "${wrong.typed}" as a correct meaning`} onPress={wrong.onSave} /> : null}
            {short ? null : askLater}
          </>
        ) : null}
      </View>
    </>
  );
}

/**
 * The mnemonics, hints and example sentences over the card, in a scroll of their own. It is part of
 * the card rather than a sheet, so the keyboard under a typed answer keeps its focus and stays up. It stops above the
 * question band, which is drawn over everything else on the card.
 */
export function MnemonicsPanel({ subject, showMeaning, showReading, onClose }: { subject: Subject; showMeaning: boolean; showReading: boolean; onClose: () => void }) {
  const c = useTheme();
  return (
    <View
      accessibilityViewIsModal
      style={{ position: 'absolute', top: space.s, left: space.s, right: space.s, bottom: BAND_HEIGHT + space.s, borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingTop: space.xs }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: MIN_TAP }}>
        <Text style={{ ...type.headline, color: c.text }}>Mnemonics</Text>
        <TextButton label="Close" accessibilityLabel="Close mnemonics" onPress={onClose} style={{ paddingHorizontal: space.s }} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.s, paddingBottom: space.m }}>
        {mnemonicSections(subject, showMeaning, showReading).map((m, i) => <Mnemonic key={i} title={m.title} markup={m.markup} onCard={false} />)}
        <Sentences subject={subject} showMeaning={showMeaning} showReading={showReading} onCard={false} />
      </ScrollView>
    </View>
  );
}

/**
 * The answer side: what it's made of and the meaning, then the reading (each only when this
 * question asked for it, so the meaning's answer never shows the reading and the reverse). The parts
 * go with the meaning, since their meanings hint at it. A lesson also lays out the mnemonics and
 * example sentences; a review leaves them to `MnemonicsPanel`, opened from `CardTools`.
 */
function SubjectDetails({ subject, parts, showMeaning, showReading, synonyms, lesson, tier, width }: {
  subject: Subject;
  /** What it's made of (`madeOf`); empty for a radical, or when the parts couldn't be read. */
  parts: Part[];
  showMeaning: boolean;
  showReading: boolean;
  synonyms: string[];
  lesson: boolean;
  tier: FitTier;
  /** The card's width, which a long reading is sized to. */
  width: number;
}) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const t = TIER_LAYOUT[tier];
  const others = otherMeaningsLine(subject);
  const groups = readingGroups(subject);
  const readings = groups.map((g) => {
    // The reading WaniKani asks for sits in a well; a kanji's readings are all the same size and weight.
    const text = g.readings.join('、');
    const size = g.type ? t.reading : wordReadingSize(text, tier, width, fontScale);
    return (
      <View
        key={g.type ?? 'reading'}
        style={{ maxWidth: '100%', alignItems: 'center', paddingHorizontal: WELL_PAD_X, paddingVertical: WELL_PAD_Y, borderRadius: radius.l, ...smooth, backgroundColor: g.asked || groups.length === 1 ? c.wkWell : undefined }}
      >
        {g.type ? <FieldLabel>{READING_TYPE_NAMES[g.type]}</FieldLabel> : null}
        <Text accessibilityLanguage="ja-JP" style={{ ...JA, fontSize: size, lineHeight: size * JA_LINE, fontWeight: '500', color: c.onWk, textAlign: 'center' }}>{text}</Text>
      </View>
    );
  });
  return (
    // A lesson has the mnemonics under these, so its blocks sit closer.
    <View style={{ gap: lesson ? space.m + 2 : t.blockGap }}>
      {showMeaning && parts.length ? <MadeOf parts={parts} layout={t} /> : null}
      {showMeaning ? (
        <View style={{ alignItems: 'center' }}>
          <Text style={{ fontSize: t.meaning, lineHeight: t.meaning * 1.2, fontWeight: '700', letterSpacing: type.heroLong.letterSpacing, color: c.onWk, textAlign: 'center' }}>{lowerGloss(primaryMeaning(subject))}</Text>
          {others ? <Text style={{ ...type.callout, color: c.onWkSoft, textAlign: 'center' }}>{others}</Text> : null}
          {synonyms.length ? <Text style={{ ...type.footnote, color: c.onWkSoft, textAlign: 'center' }}>{synonymsLine(synonyms)}</Text> : null}
        </View>
      ) : null}
      {showReading && readings.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: space.s }}>{readings}</View>
      ) : null}
      {lesson ? mnemonicSections(subject, showMeaning, showReading).map((m, i) => <Mnemonic key={i} title={m.title} markup={m.markup} onCard />) : null}
      {lesson && shownSentences(subject, showMeaning, showReading).length ? (
        <View style={{ paddingTop: space.m, borderTopWidth: hairline, borderTopColor: c.wkLine }}>
          <Sentences subject={subject} showMeaning={showMeaning} showReading={showReading} onCard />
        </View>
      ) : null}
    </View>
  );
}

type Content = {
  subject: Subject;
  labels: CornerLabels;
  parts: Part[];
  showMeaning: boolean;
  showReading: boolean;
  synonyms: string[];
  lesson: boolean;
  /** The keyboard is up, so the card is short. */
  compact: boolean;
  /** Names the question: a new one starts at its top. */
  contentKey: string;
};

/**
 * The card's scrolling content: the front, then the answer side under it. It lays itself out at the
 * largest size that fits (`chooseTier`), measuring the room it has, and remembers that room from
 * card to card so a new card is drawn at the right size the first time. `reserve` is left clear at the foot, for
 * what's drawn over it there.
 */
function CardContent({ subject, labels, parts, showMeaning, showReading, synonyms, lesson, compact, contentKey, reserve }: Content & { reserve: number }) {
  const c = useTheme();
  const window = useWindowDimensions();
  const [room, setRoom] = useState<{ width: number; height: number } | null>(null);
  const details = showMeaning || showReading;
  const tier = chooseTier(fitShape(subject, parts, { showMeaning, showReading, synonyms }), room && { ...room, height: room.height - reserve }, { fontScale: window.fontScale, lesson, compact });
  const t = TIER_LAYOUT[tier];
  const width = Math.min(room?.width ?? window.width - 2 * space.l, READABLE_WIDTH);
  const front = <SubjectFront subject={subject} tier={tier} width={width} height={details ? null : room ? room.height - reserve : Infinity} />;
  return (
    <ScrollView
      // A new question is a new scroll view, so a lesson opens at its top and not where the last one was left. It has no fade or
      // rise: a native-driven fade started as the keyboard's layout animation runs can stay at invisible (the card came up blank), and a 240 ms fade on every card read as slow. The answer flash is the feedback.
      key={contentKey}
      keyboardShouldPersistTaps="handled"
      onLayout={(e) => {
        const { width: w, height } = e.nativeEvent.layout;
        setRoom((r) => (r && Math.abs(r.width - w) < 1 && Math.abs(r.height - height) < 1 ? r : { width: w, height }));
      }}
      contentContainerStyle={{ flexGrow: 1, paddingBottom: t.padBottom + reserve }}
    >
      <Corners labels={labels} layout={t} />
      {/* The characters and their answer are centered as one group, so spare height never opens up between them. */}
      <View style={{ flexGrow: 1, justifyContent: 'center', width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
        {details ? (
          <>
            <View style={{ marginTop: frontGap(subject.characters ?? '', tier, width, window.fontScale), paddingHorizontal: FRONT_PAD_X }}>{front}</View>
            {t.divider ? <View style={{ height: hairline, marginTop: DIVIDER_GAP, marginHorizontal: t.padX, backgroundColor: c.wkLine }} /> : null}
            <View style={{ paddingTop: t.gap, paddingHorizontal: lesson ? space.l : t.padX }}>
              <SubjectDetails subject={subject} parts={parts} showMeaning={showMeaning} showReading={showReading} synonyms={synonyms} lesson={lesson} tier={tier} width={width} />
            </View>
          </>
        ) : <View style={{ paddingHorizontal: FRONT_PAD_X }}>{front}</View>}
      </View>
    </ScrollView>
  );
}

/**
 * A WaniKani item as the top card of the pile: filled with its kind's color, its content, the buttons over
 * its lower corners, and what's asked in a band at its foot. `children` are drawn over all of it (the mnemonics
 * panel, the answer flash).
 */
export function SubjectCard({ kind, waiting, noteRoom = 0, onPlay, onMnemonics, wrong, children, ...content }: Content & {
  /** What the question asks; a lesson has no band. */
  kind: 'meaning' | 'reading' | 'both' | 'lesson';
  /** How many items come after this one, drawn under it. */
  waiting: number;
  /** Height kept clear at the card's foot for a note floating there (`WaniKaniReview`'s). */
  noteRoom?: number;
  onPlay?: () => void;
  onMnemonics?: () => void;
  wrong?: WrongActions;
  children?: React.ReactNode;
}) {
  const c = useTheme();
  const ghost = useGhost();
  // The whole card is this color, not a band of it (the owner, from a mock, 24 December 2026).
  const fill = subjectColor(c, content.subject.type);
  const tools = !content.compact && !!(onPlay || onMnemonics) ? TOOLS_ROOM : 0;
  return (
    <>
      <CardsUnder waiting={waiting} />
      <CardSurface color={ghost ? undefined : fill}>
        <View style={{ flex: 1 }}>
          <CardContent {...content} reserve={Math.max(tools, noteRoom)} />
          <CardTools onPlay={onPlay} onMnemonics={onMnemonics} wrong={wrong} compact={content.compact} fill={fill} />
        </View>
        {kind !== 'lesson' ? <QuestionBand kind={kind} /> : null}
        {children}
      </CardSurface>
    </>
  );
}
