import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import type { NoteStore } from '../../anki/noteService';
import { afterCardsAsked, cramLanguageOf } from '../../core/cram';
import { failureText, Refusal } from '../../core/failure';
import { ghostWords } from '../../core/ghost';
import { noCandidatesText, type LessonWordCandidate } from '../../core/lessonWords';
import { LANGUAGE_SETTING } from '../../core/serverCopy';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { Form, Unread } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Card, ErrorNote, Help, Icon, Screen, Tappable, Text, TextButton } from '../kit';
import { CandidateChips, CramSaid } from './CramBits';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { radius, smooth, space, type, usePaper } from '../theme';
import { cramsNow, saveCram, useCollection, useCrams } from '../useCrams';
import { useWordInDeck } from '../useWordInDeck';
import { WorkingLine } from '../WorkingMark';

type Lookup = { state: 'finding' } | { state: 'found'; list: LessonWordCandidate[] } | { state: 'failed'; why: string };

/** The jottings drawn until the cram is read. */
const SAMPLE_WORDS = [12, 8, 15].map((length) => ghostWords(length));

/**
 * Make cards for all, from a cram's From the lesson: every word jotted down in the lesson is looked
 * up as Find word does (one at a time, writing nothing), the first match not already in the deck picked
 * for each, any of which can be changed or skipped. A match the deck has can't be picked, and a word
 * whose every match is in the deck is skipped. Make cards sends the picks to the note queue in one request; the
 * cards join the cram once approved, and each jotting is replaced on the cram by its card being
 * written (`afterCardsAsked`).
 */
export function CramMakeCards({ repo, id, deckFor, findWords, queue }: {
  repo: NoteStore;
  id: string;
  /** The deck a language's new notes go in (Read & Listen's), as `queue` sends them. */
  deckFor: (language: Language) => string | undefined;
  findWords: (language: Language, text: string) => Promise<LessonWordCandidate[]>;
  queue: (language: Language, entries: { entry: string; meaning: string }[]) => Promise<'queued' | 'held' | undefined>;
}) {
  const c = usePaper();
  const router = useRouter();
  const { crams } = useCrams(repo);
  const collection = useCollection(repo);
  const inDeck = useWordInDeck(repo);
  const cram = crams.find((x) => x.id === id);
  const language = cram && collection.loaded ? cramLanguageOf(cram, collection.notes) : undefined;
  // The jottings as the screen opened: one jotted meanwhile waits for the next time.
  const [words, setWords] = useState<string[]>();
  const [lookups, setLookups] = useState<Map<string, Lookup>>(new Map());
  // The candidate picked for each word, by its place in the list; -1 skips the word.
  const [picks, setPicks] = useState<Map<string, number>>(new Map());
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const sending = useRef(false);

  useEffect(() => { if (cram && !words) setWords(cram.captured ?? []); }, [cram, words]);
  useEffect(() => {
    if (!words || !language) return undefined;
    let live = true;
    (async () => {
      // One at a time: a lesson's handful, never a burst of requests.
      for (const w of words) {
        if (!live) return;
        setLookups((m) => new Map(m).set(w, { state: 'finding' }));
        let result: Lookup;
        try {
          const list = await findWords(language, w);
          result = list.length ? { state: 'found', list } : { state: 'failed', why: noCandidatesText(w, LANGUAGES[language].name) };
        } catch (e) {
          result = { state: 'failed', why: failureText(e, { next: 'Try again later from the cram.' }) };
        }
        if (!live) return;
        setLookups((m) => new Map(m).set(w, result));
      }
    })();
    return () => { live = false; };
  }, [words, language]); // eslint-disable-line react-hooks/exhaustive-deps

  const loading = !cram || !words || !collection.loaded;
  if (!loading && !language) {
    return (
      <Screen title="Make cards" largeTitle={false}>
        <SheetScroll><Help>Choose the cram's language first (Edit, on its page).</Help></SheetScroll>
      </Screen>
    );
  }
  // The jottings themselves are known as soon as the cram is read.
  const listed = words ?? cram?.captured ?? SAMPLE_WORDS;
  const name = language ? LANGUAGES[language].name : cram?.language ? LANGUAGES[cram.language].name : undefined;
  const deck = language ? deckFor(language) : undefined;
  const have = (cand: LessonWordCandidate) => inDeck(deck, cand.text);
  // The match picked for a word: the learner's, else the first the deck doesn't have; -1 when skipped.
  const pickAt = (w: string, list: LessonWordCandidate[]) => picks.get(w) ?? list.findIndex((cand) => !have(cand));
  const pickOf = (w: string) => {
    const l = lookups.get(w);
    if (l?.state !== 'found') return undefined;
    const i = pickAt(w, l.list);
    return i >= 0 && !have(l.list[i]) ? l.list[i] : undefined;
  };
  const chosen = listed.flatMap((w) => { const word = pickOf(w); return word ? [{ capture: w, word }] : []; });
  const looking = listed.some((w) => !lookups.get(w) || lookups.get(w)!.state === 'finding');

  const make = async () => {
    if (sending.current || !chosen.length || !language) return;
    sending.current = true;
    haptic.tap();
    setBusy(true);
    setProblem(undefined);
    try {
      const how = await queue(language, chosen.map(({ word }) => ({ entry: word.text, meaning: word.english })));
      if (!how) throw new Refusal(`No ${LANGUAGES[language].name} deck is chosen for new cards. Choose one in ${LANGUAGE_SETTING}.`);
      // The cram as it is now: a word jotted or a question checked while this was on its way is kept.
      const now = cramsNow().find((x) => x.id === id);
      if (now) await saveCram(repo, afterCardsAsked(now, chosen.map(({ capture, word }) => ({ capture, word: { text: word.text, english: word.english } }))));
      haptic.success();
      router.back();
    } catch (e) {
      setProblem(failureText(e, { what: "Couldn't send to Claude.", next: 'Try again.' }));
      setBusy(false);
    } finally {
      sending.current = false;
    }
  };

  return (
    <Screen
      title="Make cards"
      largeTitle={false}
      {...sheetFooter(c, (
        <>
          {problem ? <ErrorNote message={problem} /> : null}
          <Form loading={loading} gap={0} quiet><Button unread label={chosen.length === 1 ? 'Make 1 card' : `Make ${chosen.length} cards`} onPress={make} busy={busy} disabled={!chosen.length || looking} /></Form>
          <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>Claude writes them. Approve them on the cram's page and they join it.</Text>
        </>
      ))}
    >
      <SheetScroll>
        <Form loading={loading} gap={space.l}>
          {listed.map((w) => {
            const l = lookups.get(w);
            const at = l?.state === 'found' ? pickAt(w, l.list) : 0;
            // Every match is already in the deck: there's no card to make, so there's nothing to include.
            const allHave = l?.state === 'found' && l.list.every(have);
            return (
              <Card key={w} style={{ gap: space.s }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                  <View style={{ flex: 1 }}><CramSaid known={!!cram}><Text style={{ ...type.headline, color: c.text }}>{w}</Text></CramSaid></View>
                  {l?.state === 'found' && !allHave ? (
                    <TextButton label={at >= 0 ? 'Skip' : 'Include'} accessibilityLabel={at >= 0 ? `Skip ${w}` : `Make a card for ${w}`} onPress={() => setPicks((m) => new Map(m).set(w, at >= 0 ? -1 : l.list.findIndex((cand) => !have(cand))))} />
                  ) : null}
                </View>
                {!l || l.state === 'finding' ? (
                  name ? <WorkingLine text={`Finding the ${name}`} /> : <Unread><Text style={type.subhead}>{ghostWords(16)}</Text></Unread>
                ) : l.state === 'failed' ? (
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{l.why}</Text>
                ) : allHave ? (
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{l.list.length === 1 ? `${l.list[0].text} is already in your deck. It stays on the cram.` : 'Each match is already in your deck. It stays on the cram.'}</Text>
                ) : at < 0 ? (
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>Skipped. It stays on the cram.</Text>
                ) : (
                  l.list.map((cand, i) => {
                    const on = i === at;
                    const there = have(cand);
                    return (
                      <Tappable
                        key={cand.text}
                        onPress={() => { haptic.select(); setPicks((m) => new Map(m).set(w, i)); }}
                        disabled={there}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: on, disabled: there }}
                        accessibilityLabel={[cand.text, cand.reading, cand.english, there ? 'already in your deck' : ''].filter(Boolean).join(', ')}
                        scaleTo={0.98}
                        // The border is always there, clear when not picked, so picking a card doesn't shift its text.
                        style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: on ? c.accentFill : c.fill, borderRadius: radius.m, ...smooth, borderWidth: 2, borderColor: on ? c.accent : 'transparent', padding: space.m - 2 }}
                      >
                        <View style={{ flex: 1, gap: space.xs }}>
                          <Text style={{ ...type.title, color: c.text }}>{cand.text}</Text>
                          <Text style={{ ...type.subhead, color: c.textSecondary }}>{[cand.reading, cand.english].filter(Boolean).join('\n')}</Text>
                          {there ? <Text style={{ ...type.footnote, color: c.textSecondary }}>In your deck</Text> : <CandidateChips word={cand} />}
                        </View>
                        {on ? <Icon name="checkmark.circle.fill" size={20} color={c.accent} /> : null}
                      </Tappable>
                    );
                  })
                )}
              </Card>
            );
          })}
        </Form>
      </SheetScroll>
    </Screen>
  );
}
