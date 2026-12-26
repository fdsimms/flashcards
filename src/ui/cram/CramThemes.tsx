import { Stack } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { cramLanguageOf, talkSummary, themeTopic } from '../../core/cram';
import { frameLines } from '../../core/cramFrames';
import { combineWeakSpots, themeCounts, themeDeckWords, themesRequest, themesToAvoid, themeWords, weakSpots, type ThemeKind, type ThemeWord } from '../../core/cramThemes';
import { failureText } from '../../core/failure';
import { ghostWords } from '../../core/ghost';
import type { Api, CramTheme } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { correctionLines, themeCorrections } from '../../reader/corrections';
import { loadKept } from '../../reader/correctionsStorage';
import { loadParticle } from '../speakerPref';
import { loadToolMarks } from '../../tools/storage';
import { toolById } from '../../tools/tools';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Card, ErrorNote, Help, Icon, PageTitle, Screen, Segments, Tag, Tappable, Text, TextButton } from '../kit';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { type Colors, hairline, MIN_TAP, space, type, usePaper } from '../theme';
import { useCollection, useCrams } from '../useCrams';
import { PlanSteps } from './CramBits';
import { WorkingLine } from '../WorkingMark';
import { setThemeState, useThemeState } from './themeStore';
import { useKeyboardScroll } from '../useKeyboardScroll';

const chipColors = (c: Colors): Record<ThemeKind | 'new', { ink: string; fill: string }> => ({
  cram: { ink: c.accentInk, fill: c.accentFill },
  carried: { ink: c.accentInk, fill: c.accentFill },
  missed: { ink: c.danger, fill: c.dangerFill },
  fresh: { ink: c.countNew, fill: c.countNewFill },
  deck: { ink: c.textSecondary, fill: c.fill },
  new: { ink: c.goodInk, fill: c.goodFill },
});

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** What a theme's chips say: its words (`themeDeckWords`), by why they're on offer, and the ones to learn. */
export function themeChips(theme: CramTheme, words: ThemeWord[]): { key: ThemeKind | 'new'; label: string }[] {
  const n = themeCounts(theme, words);
  const out: { key: ThemeKind | 'new'; label: string }[] = [];
  if (n.cram) out.push({ key: 'cram', label: `${n.cram} in this cram` });
  if (n.carried) out.push({ key: 'carried', label: `${n.carried} from last time` });
  if (n.missed) out.push({ key: 'missed', label: `${n.missed} missed` });
  if (n.fresh) out.push({ key: 'fresh', label: `${n.fresh} recently added` });
  if (n.new) out.push({ key: 'new', label: `${n.new} new` });
  return out;
}

/**
 * Get ideas: planning step 1 when nothing was said (CramSay). Claude writes a few angles on what the
 * cram is for (its name) from the words you have (the cram's own, the ones not used last time,
 * missed, added lately, and any others of the deck that fit), what Practice has been missing, and the
 * language's sentence frames. Asked for when the screen opens, and again with Show different ideas;
 * the first is checked to start, a theme is opened to see its words and questions, and Use keeps
 * the checked ones on the cram and goes on to the words step, which adds their words. Nothing is
 * added to the deck here.
 */
export function CramThemes({ repo, api, cramId, onOpen, onUse, onSkip }: {
  repo: NoteStore;
  api: Api;
  cramId: string;
  onOpen: (index: number) => void;
  /** Keeps the checked themes on the cram, each with its words; the screen says so if this throws. */
  onUse: (themes: CramTheme[], wordsOf: ThemeWord[][]) => Promise<void>;
  /** On to the words with no talking point. */
  onSkip: () => void;
}) {
  const c = usePaper();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const { suggested } = useThemeState();
  const { crams, loaded: cramsLoaded } = useCrams(repo);
  const collection = useCollection(repo);
  const cram = crams.find((x) => x.id === cramId);
  const topic = cram ? themeTopic(cram) : '';
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  const [stretch, setStretch] = useState(suggested?.cramId === cramId ? suggested.stretch : false);
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string>();
  const asked = useRef(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [using, setUsing] = useState(false);

  const words = useMemo(
    () => (collection.loaded && language ? themeWords({ notes: collection.notes, cards: collection.cards, language, crams, now: new Date(), cram }) : []),
    [collection.loaded, collection.notes, collection.cards, language, crams],
  );
  const loading = !collection.loaded || !cramsLoaded;
  // Ideas already asked for are shown again at once; that they're in the cram's language is checked when it's known.
  const shown = suggested?.cramId === cramId && (loading || suggested.language === language) ? suggested : undefined;

  const ask = useCallback(async (more: boolean, wantStretch: boolean) => {
    if (asking || !words.length || !language) return;
    const forLanguage = language;
    const forFacts = (crams.find((x) => x.id === cramId)?.facts ?? '').replace(/\s+/g, ' ').trim();
    setAsking(true);
    setProblem(undefined);
    try {
      const marks = await loadToolMarks();
      // What Situations, Sentences, One-minute talk and Replying cards corrected lately; the ideas do without it when it can't be read.
      const [kept, corrected] = await Promise.all([loadKept(), api.corrections(forLanguage).catch(() => [])]);
      const particle = await loadParticle();
      const weak = combineWeakSpots(weakSpots(marks, forLanguage, Date.now(), (id) => toolById(id)?.title), correctionLines(themeCorrections(corrected, kept, forLanguage, Date.now())));
      const already = more && shown ? shown.shown : [];
      // Not this cram's own name: every theme is an angle on it.
      const others = crams.filter((x) => x.id !== cramId);
      const answer = await api.cramThemes(themesRequest(forLanguage, words, {
        weak, avoid: themesToAvoid(others, already), stretch: wantStretch, topic, register: crams.find((x) => x.id === cramId)?.register, particle, facts: forFacts, frames: frameLines(forLanguage),
      }));
      // Each theme's words, found now while the notes are at hand: the deck's other words it named are matched by their word.
      const wordsOf = answer.themes.map((t) => themeDeckWords(t, words, collection.notes, forLanguage));
      setThemeState({ suggested: { cramId, language: forLanguage, words, themes: answer.themes, wordsOf, facts: forFacts, shown: [...already, ...answer.themes.map((t) => t.title)], stretch: wantStretch } });
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't get theme ideas.", next: 'Try again.' }));
    } finally {
      setAsking(false);
    }
  }, [api, asking, cramId, crams, language, shown, topic, words, collection.notes]);

  // Asked once on opening, when there's nothing for this language yet.
  useEffect(() => {
    if (asked.current || !collection.loaded || !cramsLoaded || !words.length || shown) return;
    asked.current = true;
    void ask(false, stretch);
  }, [collection.loaded, cramsLoaded, words.length, shown]); // eslint-disable-line react-hooks/exhaustive-deps

  // The first idea is checked to start, so Use is one tap; asking again replaces the list, and the check.
  const firstShown = shown?.themes[0]?.title;
  useEffect(() => { setPicked(firstShown ? new Set([firstShown]) : new Set()); }, [firstShown, shown?.themes]);

  const pickStretch = (on: boolean) => {
    setStretch(on);
    haptic.select();
    void ask(false, on);
  };

  // Only themes still on screen count: asking for different ones replaces the list.
  const chosen = shown ? shown.themes.filter((t) => picked.has(t.title)) : [];
  const toggle = (title: string) => {
    haptic.select();
    setPicked((prev) => { const next = new Set(prev); if (!next.delete(title)) next.add(title); return next; });
  };
  const use = async () => {
    if (!shown || !chosen.length || using) return;
    haptic.tap();
    setUsing(true);
    try {
      await onUse(chosen, shown.themes.flatMap((t, i) => (picked.has(t.title) ? [shown.wordsOf[i] ?? []] : [])));
    } catch (e) {
      Alert.alert("Couldn't use the talking points", failureText(e, { next: 'Try again.' }));
    } finally {
      setUsing(false);
    }
  };

  // Its own language is known before its words are read.
  const speaks = language ?? cram?.language;
  const noWords = collection.loaded && !!language && !words.length;
  return (
    <Screen
      title="Plan"
      largeTitle={false}
      {...sheetFooter(c, chosen.length ? <Button label={`Use ${chosen.length} ${plural(chosen.length, 'talking point', 'talking points')}`} busy={using} onPress={() => { void use(); }} /> : null)}
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button accessibilityLabel="Skip to words" onPress={() => { haptic.tap(); onSkip(); }}>Skip</Stack.Toolbar.Button>
        </Stack.Toolbar>
      )}
    >
      <SheetScroll
        keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" keyboard={bottomPadding}
        {...scrollProps}
        top={(
          <View style={{ gap: space.m }}>
            <PlanSteps step={1} of={2} />
            <PageTitle>Get ideas</PageTitle>
            {cram && collection.loaded && !language ? <Help>Choose the cram's language first (Edit, on its page).</Help> : null}
            {speaks ? <Help>{topic ? `Ways to talk about "${topic}", from your ${LANGUAGES[speaks].name} words and your recent mistakes in Practice.` : `Things to talk about, from your ${LANGUAGES[speaks].name} words and your recent mistakes in Practice. The cram is named after the one you pick.`}</Help> : loading ? <Ghost><Help>{ghostWords(112)}</Help></Ghost> : null}
          </View>
        )}
      >
        <Segments<'comfortable' | 'stretch'>
          options={[{ value: 'comfortable', label: 'Comfortable' }, { value: 'stretch', label: 'Stretch' }]}
          value={stretch ? 'stretch' : 'comfortable'}
          onChange={(v) => pickStretch(v === 'stretch')}
        />
        {noWords && language ? <Help>{`Needs ${LANGUAGES[language].name} words you've studied at least once.`}</Help> : null}
        {problem ? <ErrorNote message={problem} onRetry={() => ask(false, stretch)} /> : null}
        {(asking || loading) && !shown ? (
          <WorkingLine text="Thinking of ideas" />
        ) : null}
        {shown?.themes.map((theme, i) => (
          <Tappable key={theme.title} onPress={() => { haptic.tap(); onOpen(i); }} accessibilityRole="button" accessibilityLabel={`Open ${theme.title}`} scaleTo={0.98}>
            {/* The thicker border comes out of the padding, so picking a theme doesn't shift its text. */}
            <Card style={picked.has(theme.title) ? { borderColor: c.accent, borderWidth: 2, padding: space.l + hairline - 2 } : undefined}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
                <Text style={{ ...type.headline, color: c.text, flex: 1 }}>{theme.title}</Text>
                <Tappable
                  onPress={() => toggle(theme.title)}
                  hitSlop={(MIN_TAP - 24) / 2}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: picked.has(theme.title) }}
                  accessibilityLabel={`Select "${theme.title}"`}
                >
                  <Icon name={picked.has(theme.title) ? 'checkmark.circle.fill' : 'circle'} size={24} color={picked.has(theme.title) ? c.accent : c.textTertiary} />
                </Tappable>
              </View>
              {theme.why ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{theme.why}</Text> : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s - 2 }}>
                {themeChips(theme, shown.wordsOf[i] ?? []).map((chip) => { const tint = chipColors(c)[chip.key]; return <Tag key={chip.key} text={chip.label} color={tint.ink} fill={tint.fill} />; })}
              </View>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>
                {[`${(shown.wordsOf[i] ?? []).length} of your ${plural((shown.wordsOf[i] ?? []).length, 'word', 'words')}`, theme.new_words.length ? `${theme.new_words.length} new` : '', talkSummary(theme)].filter(Boolean).join('\n')}
              </Text>
            </Card>
          </Tappable>
        ))}
        {shown ? (
          <TextButton icon="sparkles" label="Show different ideas" busy={asking} disabled={loading} busyLabel="Thinking of ideas" onPress={() => void ask(true, stretch)} style={{ alignSelf: 'center' }} />
        ) : null}
      </SheetScroll>
    </Screen>
  );
}

