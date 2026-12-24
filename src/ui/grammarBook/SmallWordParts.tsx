import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { grammarBook, pageRoute } from '../../tools/grammarBook/book';
import { DAI_KINDS, DAI_WORDS, daiLines, daiPattern, daiVerbs, type DaiKind } from '../../tools/grammarBook/dai';
import { smallWord, smallWordsOn } from '../../tools/grammarBook/smallWords';
import type { EnglishWays, SmallWord, WordUse } from '../../tools/grammarBook/types';
import { Chip, Group, Help, InLine, Section, Segments, Text, TextButton } from '../kit';
import { PlayPill } from '../PlayButton';
import { space, type, useTheme } from '../theme';
import { BookRow } from './BookRow';
import { BookSentence } from './BookSentence';
import type { OnPlay } from './CaseParts';
import { PatternPanel } from './PatternBlocks';
import type { LearnersBook } from './useBook';

/** A use as its row says it: "After the verb: can". */
const useLine = (u: WordUse) => `${u.where}: ${u.means}`;

/** Everything a small word does, by where it sits, each with a line. A row opens the page about that use, except the page it's on (`here`), whose rows play instead. */
export function SmallWordUses({ language, word, uses = word.uses, title, here, onPlay }: { language: Language; word: SmallWord; uses?: readonly WordUse[]; title?: string; here?: string; onPlay: OnPlay }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <Section title={title ?? `What ${word.word} does`}>
      <Group>
        {uses.map((u, i) => {
          const opens = u.page !== here;
          return (
            <BookRow key={u.key} first={i === 0} accessibilityLabel={opens ? [useLine(u), u.text, u.english].join('. ') : undefined} onPress={opens ? () => router.push(pageRoute(u.page)) : undefined} right={opens ? null : <PlayPill label={`Play "${u.text}"`} onPlay={() => onPlay(u.text, language)} />}>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{useLine(u)}</Text>
              {opens ? (
                // The row is a button, so its words aren't.
                <>
                  <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.deckName, color: c.accentInk }}>{u.text}</Text>
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{u.english}</Text>
                </>
              ) : <BookSentence language={language} marked={u.text} english={u.english} />}
            </BookRow>
          );
        })}
      </Group>
    </Section>
  );
}

/** What the small words a point's page is about do elsewhere: nothing on a page about none. */
export function UsesOnPage({ page, language, onPlay }: { page: string; language: Language; onPlay: OnPlay }) {
  return <>{smallWordsOn(page).map((w) => <SmallWordUses key={w.word} language={language} word={w} here={page} onPlay={onPlay} />)}</>;
}

/** The ways to say an English word that has more than one, each opening its page. */
export function WaysToSay({ language, ways, title, onPlay }: { language: Language; ways: EnglishWays; title: string; /** Plays a row's line in place of opening its page: where the page is this one. */ onPlay?: OnPlay }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <Section title={title} footer={ways.note ? <Help>{ways.note}</Help> : undefined}>
      <Group>
        {ways.rows.map((r, i) => (
          <BookRow key={`${r.word} ${r.when}`} first={i === 0} accessibilityLabel={onPlay ? undefined : [r.word, r.when, r.text, r.english].join('. ')} onPress={onPlay ? undefined : () => router.push(pageRoute(r.page))} right={onPlay ? <PlayPill label={`Play "${r.text}"`} onPlay={() => onPlay(r.text, language)} /> : null}>
            <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.deckName, color: c.accentInk }}>{r.word}</Text>
            <Text style={{ ...type.body, color: c.text }}>{r.when}</Text>
            {onPlay ? <BookSentence language={language} before={r.text} english={r.english} /> : (
              <>
                <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, color: c.text }}>{r.text}</Text>
                <Text style={{ ...type.subhead, color: c.textSecondary }}>{r.english}</Text>
              </>
            )}
          </BookRow>
        ))}
      </Group>
    </Section>
  );
}

/** How many of the learner's sentences are shown at once. */
const LINES_SHOWN = 3;
/** What its place decides is on the panels, so what's left is the rest of what ได้ does. */
const ON_THE_PANELS = ['can', 'cant', 'got', 'didnt'];

/** The page for ได้: before and after a verb of the learner's, its other uses, their own sentences with it, and the other words for "can". */
export function AllOfDai({ language, learner, onPlay }: { language: Language; learner: LearnersBook; onPlay: OnPlay }) {
  const c = useTheme();
  const { notes, studied, loaded } = learner;
  const [kind, setKind] = useState<DaiKind>('statement');
  const [picked, setPicked] = useState<string>();
  const [turn, setTurn] = useState(0);
  const verbs = useMemo(() => daiVerbs(notes, studied), [notes, studied]);
  const lines = useMemo(() => daiLines(notes, studied), [notes, studied]);
  const verb = verbs.find((v) => v.word === picked) ?? verbs[0];
  const [before, after] = [daiPattern(verb, 'before', kind), daiPattern(verb, 'after', kind)];
  const word = smallWord(language, 'ได้');
  const can = grammarBook(language)?.ways?.find((w) => w.says.includes('can'));
  const turns = Math.ceil(lines.length / LINES_SHOWN);
  const start = (turns ? turn % turns : 0) * LINES_SHOWN;
  const blocks = (parts: typeof before.parts) => parts.map((p) => ({ text: p.text, is: p.is, key: p.dai }));
  return (
    <>
      <Section title="Where it sits decides what it means">
        <Segments<DaiKind> options={[...DAI_KINDS]} value={kind} onChange={setKind} />
        <PatternPanel language={language} title="Before the verb: did it happen?" blocks={blocks(before.parts)} english={before.english} onPlay={onPlay} />
        <PatternPanel language={language} title="After the verb: is it possible?" blocks={blocks(after.parts)} english={after.english} onPlay={onPlay} />
        {/* The verbs come from the deck, so they wait for it rather than change once it's read. */}
        {loaded ? (
          <>
            <InLine><Help>Try it with another verb.</Help></InLine>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
              {verbs.map((v) => <Chip key={v.word} tight label={v.word} selected={v === verb} accessibilityLanguage={LANGUAGES[language].speech} onPress={() => setPicked(v.word)} />)}
            </View>
          </>
        ) : null}
      </Section>
      {word ? <SmallWordUses language={language} word={word} uses={word.uses.filter((u) => !ON_THE_PANELS.includes(u.key))} title="Its other uses" here="th.book.dai" onPlay={onPlay} /> : null}
      {lines.length ? (
        <Section title="On your cards">
          <Group>
            {lines.slice(start, start + LINES_SHOWN).map((l, i) => (
              <BookRow key={l.text} first={i === 0} right={<PlayPill label={`Play "${l.text}"`} onPlay={() => onPlay(l.text, language)} />}>
                <BookSentence language={language} before={l.before} marked={l.mark} after={l.after} english={l.english} />
              </BookRow>
            ))}
          </Group>
          {turns > 1 ? <TextButton label="Show other sentences" icon="arrow.triangle.2.circlepath" onPress={() => setTurn((t) => t + 1)} style={{ alignSelf: 'flex-start' }} /> : null}
        </Section>
      ) : null}
      {can ? <WaysToSay language={language} ways={can} title={'Three words for "can"'} onPlay={onPlay} /> : null}
      <Section title="Words with ได้ in them">
        <Group>
          {DAI_WORDS.map((w, i) => (
            <BookRow key={w.word} first={i === 0} right={<PlayPill label={`Play "${w.word}"`} onPlay={() => onPlay(w.word, language)} />}>
              <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.deckName, color: c.text }}>{w.word}</Text>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{w.means}</Text>
            </BookRow>
          ))}
        </Group>
      </Section>
    </>
  );
}
