import React, { useMemo, useState } from 'react';
import { LayoutAnimation, View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { bookPage } from '../../tools/grammarBook/book';
import { CLASSIFIER_PAGE, COUNTED_FORMS, countedEnglish, countedParts, countedText, classifierRows, mixedNouns, otherClassifiers, type ClassifierRow, type CountedForm, type CountedNoun } from '../../tools/grammarBook/counted';
import { firstSense } from '../../tools/frames';
import { THAI_COUNTING_WORDS } from '../../core/thaiCounting';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Group, Icon, Section, Segments, Text, TextButton } from '../kit';
import { useReduceMotion } from '../motion';
import { PlayPill } from '../PlayButton';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { BookRow, MarkedText, PageRow } from './BookRow';
import { BookSentence } from './BookSentence';
import { useWordChoice, type OnPlay } from './CaseParts';
import { PatternPanel } from './PatternBlocks';

/** How many classifiers are listed before Show all, and how many of the learner's nouns under one. */
const ROWS_FIRST = 6;
const NOUNS_SHOWN = 6;

/** What a noun is counted with, in a line: what the classifier counts, or that the word counts itself. */
const countedNote = (noun: CountedNoun, classifier = noun.classifiers[0]): string | undefined => {
  if (noun.word === classifier) return "This word counts itself, so it's only said once.";
  const counts = THAI_COUNTING_WORDS[classifier]?.counts;
  return counts && `${classifier} counts ${counts}.`;
};

/** A noun with its classifier in one of the four orders, to see and hear. */
function CountedPanel({ language, noun, form, onPlay }: { language: Language; noun: CountedNoun; form: CountedForm; onPlay: OnPlay }) {
  const [classifier] = noun.classifiers;
  // A word that counts itself is the noun, said where its classifier goes.
  const itself = noun.word === classifier;
  return <PatternPanel language={language} blocks={countedParts(noun.word, classifier, form).map((p) => ({ text: p.text, is: itself && p.is === 'classifier' ? 'noun' : p.is, key: p.is === 'classifier' }))} english={countedEnglish(noun, form)} note={countedNote(noun)} onPlay={onPlay} />;
}

/** The classifier page's own parts: a noun of the learner's with a number, กี่, นี้ and ไหน, and every classifier with their nouns. */
export function Classifiers({ language, nouns, onPlay }: { language: Language; nouns: readonly CountedNoun[]; onPlay: OnPlay }) {
  const [form, setForm] = useState<CountedForm>('two');
  const { word: noun, chips } = useWordChoice(useMemo(() => mixedNouns(nouns), [nouns]), language);
  return (
    <>
      {noun ? (
        <Section title="On your words">
          {chips}
          <Segments<CountedForm> options={[...COUNTED_FORMS]} value={form} onChange={setForm} />
          <CountedPanel language={language} noun={noun} form={form} onPlay={onPlay} />
        </Section>
      ) : null}
      <Section title="Leaving the noun out">
        <MarkedText language={language} text={'Once it\'s clear what you mean, the number and the classifier are enough: **สองตัว**, "two of them", or **ตัวนี้**, "this one".'} />
      </Section>
      <EveryClassifier language={language} nouns={nouns} onPlay={onPlay} />
    </>
  );
}

function EveryClassifier({ language, nouns, onPlay }: { language: Language; nouns: readonly CountedNoun[]; onPlay: OnPlay }) {
  const reduce = useReduceMotion();
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState<string>();
  const own = useMemo(() => classifierRows(nouns), [nouns]);
  const every = useMemo(() => [...own, ...otherClassifiers(own)], [own]);
  const shown = all ? every : every.slice(0, ROWS_FIRST);
  const move = () => { if (!reduce) LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut); };
  return (
    <Section title="Every classifier, with your words">
      <Group>
        {shown.map((row, i) => <Row key={row.classifier} language={language} row={row} first={i === 0} open={open === row.classifier} onToggle={() => { haptic.select(); move(); setOpen((now) => (now === row.classifier ? undefined : row.classifier)); }} onPlay={onPlay} />)}
      </Group>
      {all || every.length <= ROWS_FIRST ? null : <TextButton label="Show all classifiers" onPress={() => { move(); setAll(true); }} style={{ alignSelf: 'flex-start' }} />}
      <MarkedText language={language} text="Not sure which one? Use **อัน** for a thing, but not for a person or an animal." />
    </Section>
  );
}

const count = (n: number) => (n === 1 ? '1 of your words' : `${n} of your words`);
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** A classifier, what it counts, and the learner's nouns that go by it once it's open. */
function Row({ language, row, first, open, onToggle, onPlay }: { language: Language; row: ClassifierRow; first: boolean; open: boolean; onToggle: () => void; onPlay: OnPlay }) {
  const c = useTheme();
  const inside = (
    <>
      {first ? null : <Divider inset={space.l} />}
      <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.deckName, color: c.accentInk, minWidth: 58 }}>{row.classifier}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        {row.counts ? <Text style={{ ...type.body, color: c.text }}>{capital(row.counts)}</Text> : null}
        {row.nouns.length ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{count(row.nouns.length)}</Text> : null}
      </View>
    </>
  );
  const style = { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP + space.m, paddingVertical: space.m, paddingHorizontal: space.l } as const;
  if (!row.nouns.length) return <View accessible style={style}>{inside}</View>;
  return (
    <View>
      <HoverPressable onPress={onToggle} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={[row.classifier, row.counts, count(row.nouns.length)].filter(Boolean).join(', ')} style={({ pressed }) => ({ ...style, backgroundColor: pressed ? c.fill : 'transparent' })}>
        {inside}
        <Icon name={open ? 'chevron.up' : 'chevron.down'} size={14} color={c.textTertiary} weight="semibold" />
      </HoverPressable>
      {open ? (
        <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, overflow: 'hidden', marginBottom: space.s }}>
          <ClassifierNouns language={language} row={row} onPlay={onPlay} />
        </View>
      ) : null}
    </View>
  );
}

/** The learner's nouns a classifier counts, two of each. */
export function ClassifierNouns({ language, row, onPlay }: { language: Language; row: ClassifierRow; onPlay: OnPlay }) {
  const c = useTheme();
  const [turn, setTurn] = useState(0);
  const turns = Math.ceil(row.nouns.length / NOUNS_SHOWN);
  const start = (turns ? turn % turns : 0) * NOUNS_SHOWN;
  return (
    <>
      {row.nouns.slice(start, start + NOUNS_SHOWN).map((n, i) => {
        const text = countedText(n.word, row.classifier, 'two');
        return (
          <BookRow key={n.noteId} first={i === 0} right={<PlayPill raised label={`Play "${text}"`} onPlay={() => onPlay(text, language)} />}>
            <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.deckName, color: c.text }}>
              {text.slice(0, -row.classifier.length)}<Text style={{ color: c.accentInk }}>{row.classifier}</Text>
            </Text>
            <Text style={{ ...type.subhead, color: c.textSecondary }}>{countedEnglish(n, 'two') ?? firstSense(n.meaning)}</Text>
          </BookRow>
        );
      })}
      {turns > 1 ? <TextButton label="Show other words" icon="arrow.triangle.2.circlepath" onPress={() => setTurn((t) => t + 1)} style={{ alignSelf: 'flex-start', margin: space.m }} /> : null}
    </>
  );
}

/** A noun looked up, two of it, and the page about how that goes. */
export function CountedWith({ language, noun, onPlay }: { language: Language; noun: CountedNoun; onPlay: OnPlay }) {
  const c = useTheme();
  const text = countedText(noun.word, noun.classifiers[0], 'two');
  const note = countedNote(noun);
  return (
    <Section title={`Counted with ${noun.classifiers.join(' or ')}`}>
      <Group>
        <BookRow first right={<PlayPill label={`Play "${text}"`} onPlay={() => onPlay(text, language)} />}>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{`${noun.word}: ${noun.meaning}`}</Text>
          <BookSentence language={language} before={text.slice(0, -noun.classifiers[0].length)} marked={noun.classifiers[0]} english={countedEnglish(noun, 'two') ?? ''} />
          {note ? <Text style={{ ...type.body, color: c.text }}>{note}</Text> : null}
        </BookRow>
        <ClassifierPageRow />
      </Group>
    </Section>
  );
}

/** A classifier looked up: what it counts, and the learner's nouns that go by it. */
export function ClassifierLookedUp({ language, row, onPlay }: { language: Language; row: ClassifierRow; onPlay: OnPlay }) {
  return (
    <Section title={row.counts ? `Counts ${row.counts}` : 'A classifier'}>
      <Group>
        {row.nouns.length ? <ClassifierNouns language={language} row={row} onPlay={onPlay} /> : null}
        <ClassifierPageRow first={!row.nouns.length} />
      </Group>
    </Section>
  );
}

function ClassifierPageRow({ first }: { first?: boolean }) {
  const page = bookPage(CLASSIFIER_PAGE);
  return page ? <PageRow first={first} id={page.id} name="About classifiers" note={page.note} /> : null;
}
