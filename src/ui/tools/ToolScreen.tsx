import { AUTOPLAY_WAIT_MS, sounding, whenQuiet } from '../../core/sounding';
import { QUIET_ICON, QUIET_PLAY_LABEL, useQuietPlay } from '../quietPlay';
import { Stack, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Repo } from '../../db/repo';
import { japaneseFont, romanLanguage } from '../../core/script';
import { useReportTone, type Tone } from '../cardOutcome';
import type { Language } from '../../reader/api';
import { LANGUAGES, flaggedName } from '../../reader/languages';
import { FLAG_IMAGES } from '../flagImages';
import { type Phrase, voiced } from '../../tools/phrase';
import type { ToolPrefs } from '../../tools/prefs';
import { loadToolPrefs, saveToolPrefs, toolPrefs } from '../../tools/storage';
import { toolLanguage, type ToolInfo } from '../../tools/tools';
import { haptic } from '../haptics';
import { Icon, Screen, Tappable, Text } from '../kit';
import { Reveal } from '../motion';
import { hairline, MIN_TAP, space, type, usePaper, useTheme } from '../theme';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { useLanguageFont } from '../AppFont';
import { textMenu, useTextFont } from '../textMenu';
import { useHeaderInset } from '../useHeaderInset';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { keyboardPadding } from '../useKeyboardInset';
import { PlayPill } from '../PlayButton';
import type { PlaySound } from '../useSoundingButton';
import { FootButton, MarkButtons } from './PracticeCard';
import { useRecordedVoice } from '../useRecordedVoice';
import { AnswerButtons, RomanizationButton, SettingRomanization, useRomanShown } from '../Romanization';

/**
 * What every Practice tool's screen shares: the language menu in the header, Another one and Show
 * answer at the bottom (Missed it and Got it once the answer is showing), and the answer card
 * (the usual way to say it, read aloud in the voice chosen in Settings, Voices; other ways it's
 * said; a last form such as the formal or written one). A tool's screen gives only what's in
 * between.
 */

/**
 * The language a tool is practiced in: the one last chosen in any tool, kept between launches. A tool opened on a
 * language (`opened`, the route's `language`: Today's course card opens a unit's tools in its course's) starts in that
 * one if the tool has it, without saving it as the last one, until another is chosen here.
 */
export function useToolLanguage(tool: ToolInfo, opened?: string): [Language, (l: Language) => void] {
  const start = tool.languages.find((l) => l === opened);
  const [language, setLanguage] = useState<Language>(() => start ?? toolLanguage(tool, toolPrefs().language));
  // Set once the language is settled here (opened on one, or chosen), so the saved one read late doesn't replace it.
  const settled = useRef(!!start);
  useEffect(() => {
    if (settled.current) return;
    let live = true;
    loadToolPrefs().then((p) => { if (live && !settled.current) setLanguage(toolLanguage(tool, p.language)); });
    return () => { live = false; };
  }, [tool]);
  const choose = useCallback((l: Language) => { settled.current = true; setLanguage(l); saveToolPrefs({ language: l }); }, []);
  return [language, choose];
}

/** One of a tool's own saved choices (the step for a random time...), kept between launches. */
export function useToolPref<K extends Exclude<keyof ToolPrefs, 'language'>>(key: K): [ToolPrefs[K], (value: ToolPrefs[K]) => void] {
  const [value, setValue] = useState<ToolPrefs[K]>(() => toolPrefs()[key]);
  useEffect(() => {
    let live = true;
    loadToolPrefs().then((p) => { if (live) setValue(p[key]); });
    return () => { live = false; };
  }, [key]);
  const choose = useCallback((v: ToolPrefs[K]) => { setValue(v); saveToolPrefs({ [key]: v } as Partial<ToolPrefs>); }, [key]);
  return [value, choose];
}

/**
 * Whether the answer is showing, and reading it aloud: showing it reads it once. Once it's marked
 * Missed it, `missed` keeps it up with the rule behind it (rules.ts) until Next.
 */
export function useAnswer(repo: Repo, language: Language, say?: (p: Phrase) => ReturnType<PlaySound>) {
  const voice = useRecordedVoice(repo);
  // A tool that says its words another way (the script drill's several voices) passes `say`; it is read through a ref so a new function each render doesn't rebuild `speak`.
  const sayRef = useRef(say);
  sayRef.current = say;
  const [shown, setShown] = useState(false);
  const [missed, setMissed] = useState(false);
  // Counts what was asked for, so a sound still waiting its turn gives way to a newer one, Next or leaving.
  const asked = useRef(0);
  useEffect(() => () => { asked.current++; voice.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => {
    const speak = (p: Phrase): ReturnType<PlaySound> => {
      asked.current++;
      if (sayRef.current) return sayRef.current(p);
      return voice.say(voiced(p), LANGUAGES[language].speech, { word: true });
    };
    return {
      shown,
      missed,
      speak,
      /** Records what will be said before it is (`useAnswerReady`). */
      prepare: (p: Phrase) => voice.prepare(voiced(p), LANGUAGES[language].speech),
      /** `speak` once what is playing has finished: for a sound a pick brings, which nobody asked to hear over the last one. */
      speakWhenQuiet: (p: Phrase) => {
        const mine = ++asked.current;
        void whenQuiet(sounding, AUTOPLAY_WAIT_MS).then(() => { if (mine === asked.current) speak(p); });
      },
      /** Hides it again: the question changed. */
      hide: () => { asked.current++; voice.stop(); setShown(false); setMissed(false); },
      /** Show answer: shows it and reads `first` aloud. */
      show: (first: Phrase | undefined) => {
        setShown(true);
        if (first) speak(first);
      },
      /** Missed it, with a rule to show: the answer stays up, the rule under it. */
      miss: () => setMissed(true),
    };
  }, [shown, missed, voice, language]);
}

/**
 * Records a question's answer while it's being thought about, so it's heard as soon as it shows. After
 * `READY_DELAY_MS` on the question, so one skipped past, or a clock being turned, isn't recorded.
 */
export function useAnswerReady(answer: Pick<ReturnType<typeof useAnswer>, 'prepare'>, phrase: Phrase | undefined) {
  const { prepare } = answer;
  const text = phrase?.text;
  const latest = useRef(prepare);
  latest.current = prepare;
  useEffect(() => {
    if (!text) return;
    const t = setTimeout(() => latest.current({ text }), READY_DELAY_MS);
    return () => clearTimeout(t);
  }, [text]);
}
const READY_DELAY_MS = 500;

/** The footer's two buttons when a tool needs other than Another one and Show answer (a quiz's Check, Try again, Next). No `secondary` leaves the primary button the whole width. */
export interface ToolActions {
  secondary?: { label: string; onPress: () => void };
  primary: { label: string; onPress: () => void; disabled?: boolean };
}

export function ToolScreen({ tool, language, onLanguage, shown, onRandomize, onShow, onMark, actions, menu, footer, fill, lockGesture, top, children }: {
  tool: ToolInfo;
  language: Language;
  onLanguage: (l: Language) => void;
  shown: boolean;
  onRandomize: () => void;
  onShow: () => void;
  /**
   * Once the answer is showing, Missed it and Got it take the footer's place: each marks the answer
   * (useMarks) and moves on, unless the tool passes `actions` of its own.
   */
  onMark: (right: boolean) => void;
  /** Replaces the footer's Another one and Show answer. */
  actions?: ToolActions;
  /**
   * The tool's own options, as `Stack.Toolbar.Menu inline` sections in an array (a Fragment isn't
   * flattened by the toolbar): the gear then opens a menu of them and Practice settings, so the
   * header keeps its two buttons and the title its room. A card tool keeps its options off the card.
   */
  menu?: React.ReactNode[];
  /** Replaces the whole footer, for a card tool whose buttons are its own (PracticeCard.tsx); `false` for none. */
  footer?: React.ReactNode;
  /** The tool is one card that fills the screen between the header and the footer, as Review's does, instead of a page that scrolls on the sheet. */
  fill?: boolean;
  /** Without `fill`: what lies on the table over the sheet, the one thing to do next (`SheetScroll`). */
  top?: React.ReactNode;
  /** Turns off the screen's swipe back, for a card that is swiped sideways. */
  lockGesture?: boolean;
  children: React.ReactNode;
}) {
  // The keyboard's height pads the whole screen, not just the list, so Check and Next in the footer
  // stay above it: the number and decimal pads have no Return key to submit with.
  const { scrollProps, bottomPadding: keyboard } = useKeyboardScroll();
  const insets = useSafeAreaInsets();
  // A `fill` tool isn't a ScrollView, so nothing moves it below the native header: pad it (useHeaderInset).
  const header = useHeaderInset();
  const router = useRouter();
  const paper = usePaper();
  const name = LANGUAGES[language].name;
  const text = useTextFont(language);
  const openSettings = () => router.push({ pathname: '/settings-page', params: { page: 'practice' } });
  // A page on the sheet has its buttons on the paper too; a card's lie on the table under it.
  const buttons = footer ?? (!actions && shown ? <MarkButtons onMark={onMark} /> : (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {actions ? (
        <>
          {actions.secondary ? <FootButton variant="secondary" label={actions.secondary.label} style={{ flex: 1 }} onPress={actions.secondary.onPress} /> : null}
          <FootButton label={actions.primary.label} style={{ flex: 1 }} onPress={actions.primary.onPress} disabled={actions.primary.disabled} />
        </>
      ) : (
        <>
          <FootButton variant="secondary" label="Another one" style={{ flex: 1 }} onPress={onRandomize} />
          <FootButton label="Show answer" style={{ flex: 1 }} onPress={onShow} />
        </>
      )}
    </View>
  ));
  return (
    <SettingRomanization>
    <View style={{ flex: 1, paddingBottom: keyboardPadding(keyboard, insets.bottom) }}>
    <Screen
      title={tool.title}
      largeTitle={false}
      toolbar={(
        <Stack.Toolbar placement="right">
          {tool.languages.length > 1 && !tool.anyLanguage ? <Stack.Toolbar.Menu title="Language" icon={FLAG_IMAGES[language]} iconRenderingMode="original" accessibilityLabel={`Language: ${name}. Change the language`}>
            {tool.languages.map((l) => (
              <Stack.Toolbar.MenuAction key={l} isOn={l === language} onPress={() => onLanguage(l)}>{flaggedName(l)}</Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu> : null}
          {textMenu(text)}
          {menu?.length ? (
            <Stack.Toolbar.Menu icon="gearshape" accessibilityLabel="Options and settings">
              {menu}
              <Stack.Toolbar.Menu inline>
                <Stack.Toolbar.MenuAction icon="gearshape" onPress={openSettings}>Practice settings</Stack.Toolbar.MenuAction>
              </Stack.Toolbar.Menu>
            </Stack.Toolbar.Menu>
          ) : <Stack.Toolbar.Button icon="gearshape" accessibilityLabel="Practice settings" onPress={openSettings} />}
        </Stack.Toolbar>
      )}
      lockGesture={lockGesture}
      {...(fill ? { footer: buttons } : sheetFooter(paper, buttons))}
    >
      {fill ? (
        <View ref={header.ref} onLayout={header.onLayout} style={{ flex: 1, ...header.hold, paddingTop: header.top }}><ToolLanguage.Provider value={language}>{children}</ToolLanguage.Provider></View>
      ) : (
        <SheetScroll top={top} keyboardShouldPersistTaps="handled" {...scrollProps}>
          <ToolLanguage.Provider value={language}>{children}</ToolLanguage.Provider>
        </SheetScroll>
      )}
    </Screen>
    </View>
    </SettingRomanization>
  );
}

/**
 * How an answer went, the same in every Practice quiz: a symbol, then "Right.", or after a miss "Incorrect. It's …"
 * for a pick among a few choices (right or not, nothing in between) and "Not quite. It's …" for a typed or spoken answer, which can be partly right.
 */
export function Status({ tone, children }: { tone: Tone; children: string }) {
  const c = useTheme();
  useReportTone(tone);
  const color = tone === 'good' ? c.countDue : tone === 'warn' ? c.warning : c.danger;
  const name = tone === 'good' ? 'checkmark.circle.fill' : tone === 'warn' ? 'exclamationmark.circle.fill' : 'xmark.circle.fill';
  return (
    <View accessible accessibilityRole="text" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
      <Icon name={name} size={20} color={color} />
      <Text style={{ ...type.headline, color, flex: 1 }}>{children}</Text>
    </View>
  );
}

export interface Answer {
  everyday: Phrase;
  also: Phrase[];
  /** The last section: its heading ("Formal", "As written") and what it holds; none when the question already shows it. */
  last?: { title: string; phrase: Phrase };
}

/**
 * What an answer shows: the usual way to say it, its rule after a miss, other ways, a last form.
 * `centered` is for a card's back (PracticeCard.tsx), where the corner's play button plays the
 * main answer, so the row has none of its own.
 */
export function AnswerContent({ answer, rule, onPlay, centered, play }: { answer: Answer; rule?: string; onPlay: (p: Phrase) => ReturnType<PlaySound>; centered?: boolean; /** A centered answer's own play button, drawn beside the romanization button. */ play?: React.ReactNode }) {
  const c = useTheme();
  const ja = useJapaneseFont();
  const speech = useToolSpeech();
  const romanShown = useRomanShown();
  return (
    <Reveal style={{ gap: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
        <View style={{ flex: 1, gap: space.xs }}>
          <Text selectable accessibilityLanguage={speech} style={{ ...type.cardBack, color: c.text, textAlign: centered ? 'center' : 'left', ...ja(answer.everyday.text) }}>{answer.everyday.text}</Text>
          {answer.everyday.roman && romanShown ? <Text accessibilityLanguage={romanLanguage(answer.everyday.roman, speech)} style={{ ...type.subhead, color: c.textSecondary, textAlign: centered ? 'center' : 'left', ...ja(answer.everyday.roman) }}>{answer.everyday.roman}</Text> : null}
          {play ? null : answer.everyday.roman ? <RomanizationButton /> : null}
        </View>
        {centered ? null : <PlayButton label="Play the answer" onPress={() => onPlay(answer.everyday)} />}
      </View>
      {play ? <AnswerButtons play={play} romanized={!!answer.everyday.roman} /> : null}
      {rule ? <RuleLine rule={rule} /> : null}
      {answer.also.length ? <Ways title="Also said" phrases={answer.also} onPlay={onPlay} /> : null}
      {answer.last ? <Ways title={answer.last.title} phrases={[answer.last.phrase]} onPlay={onPlay} /> : null}
    </Reveal>
  );
}

/** The rule behind an answer (rules.ts), shown after a miss: why it's said this way. `then` is a second rule under it, past a line, by the same lightbulb. */
export function RuleLine({ rule, then }: { rule: React.ReactNode; then?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View accessible accessibilityRole="text" style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
      <Icon name="lightbulb" size={16} color={c.textSecondary} />
      <View style={{ flex: 1, gap: space.s }}>
        <Text selectable style={{ ...type.subhead, color: c.text }}>{rule}</Text>
        {then ? <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.raisedEdge }} /> : null}
        {then ? <Text selectable style={{ ...type.subhead, color: c.text }}>{then}</Text> : null}
      </View>
    </View>
  );
}

/** The language a Practice tool is in, for the play buttons below its ToolScreen. */
export const ToolLanguage = React.createContext<Language | null>(null);

/** Japanese's face for a phrase of the tool's language (script.ts): a time or a price can be all kanji. */
function useJapaneseFont() {
  const language = React.useContext(ToolLanguage);
  // The language's own font, which can draw Japanese itself (Text menu), else the app's.
  const font = useLanguageFont(language);
  return (text: string) => japaneseFont(text, language === 'ja' ? 'ja' : undefined, font);
}

/** The speech tag of the tool's language, to mark its text with so it draws in the language's font (`accessibilityLanguage`). */
function useToolSpeech(): string | undefined {
  const language = React.useContext(ToolLanguage);
  return language ? LANGUAGES[language].speech : undefined;
}

/** The play button beside a phrase, with a link to the language's voice. `label` says what it plays, for VoiceOver ("Play the answer"). */
export function PlayButton({ label, onPress }: { label: string; onPress: PlaySound }) {
  const language = React.useContext(ToolLanguage);
  return <PlayPill label={label} onPlay={onPress} speech={language ? LANGUAGES[language].speech : undefined} />;
}

/** The other ways the app teaches to say a sentence just answered (`FrameView.also`), under it. Nothing where there are none. */
export function AlsoSaid({ language, phrases, say }: { language: Language; phrases: Phrase[]; say: (text: string, speech: string) => void }) {
  const speech = LANGUAGES[language].speech;
  if (!phrases.length) return null;
  return (
    <View style={{ alignSelf: 'stretch' }}>
      <ToolLanguage.Provider value={language}><Ways title="Also said" phrases={phrases} onPlay={(p) => { if (speech) say(voiced(p), speech); }} /></ToolLanguage.Provider>
    </View>
  );
}

/** Other ways to say it, under a small heading: each tappable to hear it, with a speaker at its end to say so. */
export function Ways({ title, phrases, onPlay }: { title: string; phrases: Phrase[]; onPlay: (p: Phrase) => void }) {
  const c = useTheme();
  const quiet = useQuietPlay();
  const ja = useJapaneseFont();
  const speech = useToolSpeech();
  const romanShown = useRomanShown();
  return (
    <View style={{ gap: space.s, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{title}</Text>
      {phrases.map((p) => {
        const roman = romanShown ? p.roman : undefined;
        return (
        <Tappable
          key={p.text}
          onPress={quiet ?? (() => { haptic.tap(); onPlay(p); })}
          accessibilityRole="button"
          accessibilityLabel={quiet ? `${[p.text, roman, p.note].filter(Boolean).join(', ')}. ${QUIET_PLAY_LABEL}` : `Play ${[p.text, roman, p.note].filter(Boolean).join(', ')}`}
          scaleTo={0.99}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP }}
        >
          <View style={{ flex: 1, gap: space.xs }}>
            <Text accessibilityLanguage={speech} style={{ ...type.body, color: c.text, ...ja(p.text) }}>{p.text}</Text>
            {roman || p.note ? (
              <Text style={{ ...type.footnote, color: c.textSecondary, ...ja(roman ?? '') }}>{[roman, p.note].filter(Boolean).join('\n')}</Text>
            ) : null}
          </View>
          <Icon name={quiet ? QUIET_ICON : 'speaker.wave.2.fill'} size={16} color={quiet ? c.textSecondary : c.accent} />
        </Tappable>
        );
      })}
    </View>
  );
}
