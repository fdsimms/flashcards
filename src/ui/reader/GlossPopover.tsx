import { useRouter } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ipaGuideFor } from '../../tools/ipaGuide';
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { type Api, type GlossLanguage, type GrammarChoice, type Language, type StoryCharacter, type TextGrammar, type Word } from '../../reader/api';
import { helperNote } from '../../reader/formPrimer';
import { COMMON_WORD_STATUS, inDeck, needsMeaning, wordStatus } from '../../reader/languages';
import { wordFrequency } from '../../reader/frequency';
import { type TapMode } from '../../reader/guess';
import { Pop } from '../motion';
import { ReadWordTitle } from './ReadWordTitle';
import { ReadGlossLine } from './ReadWordTips';
import { ReadGrammarNote } from './ReadGrammarNote';
import { ReadFormChip, ReadFormSheet } from './ReadFormSheet';
import { hereIs } from '../../tools/grammarBook/smallWords';
import { WhatItDoes } from '../grammarBook/WhatItDoes';
import { ReadFrequency } from './ReadFrequency';
import { ReadKanji } from './ReadKanji';
import { GuessPrompt, QuizChoices, rightAnswer } from './ReadWordGuess';
import { ReaderWordPanel } from './ReaderWordPanel';
import { characterOfWord, firstSeen } from '../../reader/xray';
import { WordActionGroup, WordActionRow, WordPlayButton } from './ReadWordActions';
import { useAccentDictionary } from '../accentDictionaryFile';
import { accentsOf, readingWithAccents } from '../../core/accentDictionary';
import { isNorwegian, toneChip, tonesOf } from '../../core/norwegianTones';
import { LANGUAGE_SETTING } from '../../core/serverCopy';
import { wordToneShape } from '../../core/wordTone';
import { useNorwegianTones } from '../norwegianTonesFile';
import { useDeckLookup } from '../useDeckHasWord';
import { useHeldWords } from '../held';
import { useNoteQueue } from '../useNoteQueue';
import { wordQueued } from '../../reader/noteQueue';
import { lift, popupBox, space, type, useTheme } from '../theme';
import { Icon, Tappable, Text } from '../kit';

/** A tapped word and where, with how its meaning is held back (`guess`, reader/guess.ts), none to show it at once. */
export type Tapped = {
  word: Word; x: number; y: number; guess?: TapMode;
  /** The word's quiz was already answered on this reading (`Session.quizAnswers`): its record is shown in place of asking again. */
  answered?: { picked: number | null };
};

const POPOVER_WIDTH = 290;
// Space between the tap and the popover's edge, enough to clear the tapped word.
const POPOVER_GAP = 28;

export function GlossPopover({ tapped, sentence, docked, characters, onXray, language, wordLanguage, meaningLookup, grammar, api, grammarChosen, onGrammarChosen, flagged, onToggleFlag, onAsk, onReveal, onQuizAnswer, onPlay, onAddToDeck, noDeckFor, about, onClose }: {
  tapped: Tapped | null;
  /** The words of the line the tapped word is in, itself among them: what says why it has its form (ReadFormSheet), or what a small word does there (WhatItDoes). Left out where it isn't in a line. */
  sentence?: readonly Word[];
  /**
   * On a window wide enough (`sidePanelFits`), the same content stays in a panel at the screen's right edge
   * (ReaderWordPanel.tsx) instead of opening over the text: there with no word tapped too, so the text never shifts.
   */
  docked?: boolean;
  /** The series' characters as of this episode (X-Ray): a name word that is one shows who they are in place of "A name". */
  characters?: StoryCharacter[];
  /** Opens the X-Ray sheet, offered on a character's name. */
  onXray?: () => void;
  /** The language the word is in, for its form's explanation; none, and no form chip is shown. */
  language?: Language;
  /**
   * The language the word is in, for whether the deck has it or it's waiting in the note queue. Required: without it a
   * word the deck has reads "Not in your deck" and offers Add to deck.
   */
  wordLanguage: GlossLanguage | undefined;
  /**
   * Looks up the meaning of a word that has none (`needsMeaning`), asked when the popover opens on one and shown in
   * its place ("Looking up the meaning" until it answers). Left out where the screen doesn't know the line's English.
   */
  meaningLookup?: (word: Word) => Promise<string | null>;
  grammar: TextGrammar | null;
  api: Api;
  grammarChosen: Record<string, GrammarChoice>;
  onGrammarChosen: (id: string, state: GrammarChoice) => void;
  flagged: boolean;
  onPlay: () => void;
  /** null when marking isn't recorded (reading a past text). */
  onToggleFlag: (() => void) | null;
  /** Opens the phrase popup on this word, with its question field open (ReaderPhrase.tsx); null where Claude can't be asked (offline, a word outside the text's lines). */
  onAsk?: (() => void) | null;
  /** The meaning of a word that was held back (`tapped.guess`) has just been shown: a lookup. */
  onReveal?: () => void;
  /** The quiz on a known word was answered: right, or wrong (a wrong pick or "I don't know"). A record, not a lookup. */
  onQuizAnswer?: (right: boolean, picked: number | null) => void;
  /** Opens the note editor on this word; null when the word is in the deck or isn't in the language being read. */
  onAddToDeck: (() => void) | null;
  /** The name of the text's language when Read & Listen names no deck for it: the popover says why there's no Add to deck. Left out where Add isn't offered on purpose. */
  noDeckFor?: string;
  /** How many more words can be added to the deck today. */
  /** Lines the screen adds about the word, under what it means (Watch's HeardWordNote). */
  about?: ReactNode;
  onClose: () => void;
}) {
  const c = useTheme();
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  // Measured on first layout (drawn invisible until then), since a long gloss wraps.
  const [popHeight, setPopHeight] = useState(0);
  // Which side of the word the popover opened on, decided once per tap from its first measured height. Answering the quiz
  // shrinks the popover, and re-deciding then would flip a popover that opened below the word to above it.
  const [side, setSide] = useState<'above' | 'below' | null>(null);
  // The form chip's explanation replaces the popover while it's open.
  const [showForm, setShowForm] = useState(false);
  // As does what a small Thai word does in its sentence (ได้, แล้ว), which opens from a chip of its own.
  const [showHere, setShowHere] = useState(false);
  // A word whose meaning is held back (`tapped.guess`): whether it has been shown, and the quiz
  // choice picked (null for "I don't know").
  const [revealed, setRevealed] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  // The meaning looked up for the tapped word: null while it's being asked for, '' when there is none to show.
  const [looked, setLooked] = useState<string | null>('');
  useEffect(() => { setPopHeight(0); setShowForm(false); setShowHere(false); setRevealed(false); setPicked(null); setSide(null); }, [tapped]);
  // A Japanese word's reading with its accent, once the accent dictionary is downloaded (Settings, Speaking).
  const accentDictionary = useAccentDictionary();
  // A Norwegian word's tone, from the tone dictionary shipped in the app (src/core/norwegianTones.ts).
  const norwegianTones = useNorwegianTones(isNorwegian(language ?? undefined));
  const tones = tapped && norwegianTones ? tonesOf(norwegianTones, tapped.word.text) : [];
  // A word the deck has as a new card reads as unknown to the server; the phone's collection knows better.
  const { has: unstudiedInDeck, pending: deckPending } = useDeckLookup(tapped?.word, wordLanguage);
  // A word already added is in the note queue (or held for it) until it's approved, and isn't a note yet.
  const { queue } = useNoteQueue(api);
  const held = useHeldWords();
  const queued = !!tapped && !!wordLanguage && wordQueued(queue?.items ?? [], held, wordLanguage, [tapped.word.text, tapped.word.lemma]);
  useEffect(() => {
    // Waits for the deck lookup: its answer adds or removes rows, and the popup would open at one height and then resize.
    if (!tapped || side || popHeight <= 0 || deckPending) return;
    setSide(tapped.y - POPOVER_GAP - popHeight >= insets.top + space.s ? 'above' : 'below');
  }, [tapped, side, popHeight, insets.top, deckPending]);
  useEffect(() => {
    setLooked('');
    if (!tapped || !meaningLookup || tapped.guess || !needsMeaning(tapped.word)) return;
    // The tap that opened another word, or closed this one, drops the answer.
    let current = true;
    setLooked(null);
    meaningLookup(tapped.word).then((meaning) => { if (current) setLooked(meaning ?? ''); }, () => { if (current) setLooked(''); });
    return () => { current = false; };
  }, [tapped]); // eslint-disable-line react-hooks/exhaustive-deps -- a new lookup function each render is the same lookup; the tap is what changes it
  if (!tapped) return docked ? <ReaderWordPanel /> : null;
  const character = characterOfWord(tapped.word, characters);
  const word = unstudiedInDeck ? { ...tapped.word, deck: true } : tapped.word;
  // The form chip's explanation: in place of the popover, and over the panel, which stays and shows the word again once it's closed.
  const formSheet = showForm && language && tapped.word.form ? <ReadFormSheet api={api} language={language} word={tapped.word} sentence={sentence} onClose={docked ? () => setShowForm(false) : onClose} /> : null;
  const here = sentence && language ? hereIs(language, sentence, sentence.indexOf(tapped.word)) : undefined;
  const hereSheet = showHere && language && here ? <WhatItDoes language={language} word={tapped.word} here={here} onPlay={onPlay} onClose={docked ? () => setShowHere(false) : onClose} /> : null;
  const sheet = formSheet ?? hereSheet;
  if (sheet && !docked) return sheet;
  const popWidth = Math.min(POPOVER_WIDTH, width - 2 * space.l);
  const left = Math.min(Math.max(tapped.x - 40, space.l), width - popWidth - space.l);
  // Above the word when it clears the status bar, so the finger and the word both stay visible;
  // otherwise below it, and never past the bottom edge. `side` keeps the choice made at first measure.
  const top = Math.min(side === 'below' ? tapped.y + POPOVER_GAP : tapped.y - POPOVER_GAP - popHeight, height - popHeight - insets.bottom - space.s);
  // The IPA's and the deck icon's tooltips open above the popover's text, and below it when the popover is too near the top of the screen.
  const tipBelow = docked || top < insets.top + 40;
  const mode = tapped.guess ?? null;
  // Meaning held back until asked for.
  const answered = tapped.answered ?? null;
  const trying = !!mode && !revealed && !answered;
  const shownPick = answered ? answered.picked : picked;
  const reveal = () => { setRevealed(true); onReveal?.(); };
  const actions: Parameters<typeof WordActionRow>[0][] = [];
  if (trying) {
    if (!mode.quiz) actions.push({ icon: 'eye', label: 'Show meaning', accessibilityLabel: `Show the meaning of ${tapped.word.text}`, onPress: reveal, chevron: false });
    // Marking a word unknown says its meaning wasn't known, so it's shown too.
    if (onToggleFlag) actions.push({ icon: flagged ? 'flag.slash' : 'flag', label: flagged ? 'Unmark' : 'Mark as unknown', onPress: () => { reveal(); onToggleFlag(); }, chevron: false });
  } else {
    if (character && onXray) actions.push({ icon: 'person.2', label: 'See all characters', onPress: onXray });
    if (onAsk) actions.push({ icon: 'sparkles', label: 'Ask Claude', accessibilityLabel: `Ask Claude about ${tapped.word.text}`, onPress: onAsk, chevron: false });
    if (onAddToDeck && !unstudiedInDeck && !queued) actions.push({ icon: 'plus.circle', label: 'Add to deck', accessibilityLabel: `Add ${tapped.word.text} to your deck`, onPress: onAddToDeck });
    if (onToggleFlag) actions.push({ icon: flagged ? 'flag.slash' : 'flag', label: flagged ? 'Unmark' : 'Mark as unknown', onPress: onToggleFlag, chevron: false });
    // What the IPA's symbols mean (IpaSheet.tsx). The popup closes first: iOS won't open a sheet over it. The IPA's own tap keeps saying where it's from.
    const ipaLanguage = language && tapped.word.ipa ? ipaGuideFor(language) : undefined;
    if (ipaLanguage) actions.push({ icon: 'waveform', label: "How it's said", accessibilityLabel: `How ${tapped.word.text} is said, sound by sound`, onPress: () => { onClose(); router.push({ pathname: '/ipa', params: { ipa: tapped.word.ipa!, language: ipaLanguage } }); } });
  }
  const content = (
    <>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
          <View style={{ flex: 1, gap: space.xs }}>
            <ReadWordTitle text={tapped.word.text} pronunciation={tapped.word} ipaTip={{ below: tipBelow }} />
            {trying ? (
              <GuessPrompt
                mode={mode}
                onPick={(i) => {
                  setPicked(i);
                  if (i === mode.quiz?.answer) {
                    // Stays open so the meaning is seen; not a lookup, since it was recalled.
                    rightAnswer();
                    setRevealed(true);
                    onQuizAnswer?.(true, i);
                    return;
                  }
                  onQuizAnswer?.(false, i);
                  reveal();
                }}
                onGiveUp={() => { onQuizAnswer?.(false, null); reveal(); }}
              />
            ) : (
              <>
                {tapped.word.lemma ? <Text style={{ ...type.footnote, color: c.textSecondary }}>Dictionary form: {tapped.word.lemma}</Text> : null}
                <ReadGlossLine
                  word={tapped.word}
                  below={tipBelow}
                  meaning={mode?.quiz && (revealed || answered) ? <QuizChoices choices={mode.quiz.choices} answer={mode.quiz.answer} picked={shownPick} settled={!!answered} /> : looked === null ? <Text style={{ ...type.body, color: c.textSecondary, flexShrink: 1 }}>Looking up the meaning</Text> : looked ? <Text style={{ ...type.body, color: c.text, flexShrink: 1 }}>{looked}</Text> : character ? <Text style={{ ...type.body, color: c.text, flexShrink: 1 }}>{character.description}</Text> : undefined}
                />
                {(tapped.word.form && helperNote(tapped.word.form)) || tapped.word.contraction ? (
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{(tapped.word.form && helperNote(tapped.word.form)) || tapped.word.contraction}</Text>
                ) : null}
                {tapped.word.form && language ? <ReadFormChip name={tapped.word.form.name} onPress={() => setShowForm(true)} /> : null}
                {here ? <ReadFormChip name="What it does here" onPress={() => setShowHere(true)} /> : null}
                {tapped.word.translit ? <Text style={{ ...type.body, color: c.textSecondary }} selectable>{(language === 'ja' && accentDictionary && readingWithAccents(tapped.word.translit, accentsOf(accentDictionary, tapped.word.text, tapped.word.translit))) || tapped.word.translit}</Text> : null}
                {tones.length ? (
                  // The popup closes first: iOS won't open a sheet over it.
                  <Tappable onPress={() => { onClose(); router.push('/norwegian-tones'); }} accessibilityRole="button" accessibilityHint="Explains the two Norwegian word tones, with words to hear." style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, alignSelf: 'flex-start' }}>
                    <Text style={{ ...type.subhead, color: c.textSecondary }}>{tones.length === 1 ? `${toneChip(tones)}: ${wordToneShape(tones[0])}` : toneChip(tones)}</Text>
                    <Icon name="info.circle" size={13} color={c.accent} />
                  </Tappable>
                ) : null}
                {tapped.word.kanji?.length ? <ReadKanji kanji={tapped.word.kanji} /> : null}
                <ReadFrequency word={tapped.word} />
                {character ? <Text style={{ ...type.footnote, color: c.textSecondary }}>Character. {firstSeen(character)}</Text> : inDeck(word) || (wordStatus(word) === COMMON_WORD_STATUS && wordFrequency(word)) ? null : (
                  <Text style={{ ...type.footnote, color: c.textSecondary }}>{wordStatus(word)}</Text>
                )}
                {noDeckFor && !inDeck(word) && !character && tapped.word.status !== 'name' ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{`No deck is set for ${noDeckFor}. To add words, choose one in ${LANGUAGE_SETTING}.`}</Text> : null}
              </>
            )}
          </View>
          <WordPlayButton onPress={onPlay} />
        </View>
        {about}
        {grammar && !trying ? <ReadGrammarNote grammar={grammar} api={api} chosen={grammarChosen[grammar.id]} onChosen={onGrammarChosen} /> : null}
        {actions.length > 0 ? (
          <WordActionGroup>
            {actions.map((a, i) => <WordActionRow key={a.label} first={i === 0} {...a} />)}
          </WordActionGroup>
        ) : null}
    </>
  );
  const card = { ...popupBox(c), padding: space.l, gap: space.xs };
  if (docked) return <><ReaderWordPanel><View style={card}>{content}</View></ReaderWordPanel>{sheet}</>;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <View
        onLayout={(e) => setPopHeight(e.nativeEvent.layout.height)}
        onAccessibilityEscape={onClose}
        style={{ position: 'absolute', top, left, width: popWidth, opacity: popHeight > 0 && side ? 1 : 0 }}
      >
      {/* Springs up from the word once measured; the box that measures is the one around it. */}
      <Pop ready={popHeight > 0 && !!side} style={{ ...card, ...lift(c, 'high') }}>
        {content}
      </Pop>
      </View>
    </Modal>
  );
}
