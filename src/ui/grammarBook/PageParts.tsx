import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import type { CourseProgress } from '../../tools/courses';
import { correctedPoints } from '../../tools/correctedPoints';
import { pageOpens, pageRoute } from '../../tools/grammarBook/book';
import { contrastWords } from '../../tools/grammarBook/contrastPage';
import { elsewhere } from '../../tools/grammarBook/elsewhere';
import { unitLines } from '../../tools/grammarBook/whereYouAre';
import { verbTables } from '../../tools/grammarBook/yourWords';
import { shownStress } from '../../tools/russian/stress';
import { VerbTable } from '../ConjugationTable';
import { CorrectionLines } from '../CorrectionLines';
import { Group, Section, Text, TextButton } from '../kit';
import { PlayPill } from '../PlayButton';
import { speakerPref } from '../speakerPref';
import { space, type, useTheme } from '../theme';
import { BookRow } from './BookRow';
import { BookSentence } from './BookSentence';
import type { OnPlay } from './CaseParts';

/** The course unit that teaches a point and what its card is doing, under its page's name. Held open while the course is worked out, so the page doesn't move when it's in. */
export function UnitLine({ language, point, course, read }: { language: Language; point: string; course?: CourseProgress; read: boolean }) {
  const c = useTheme();
  const lines = read ? unitLines(language, point, course) : [' '];
  if (!lines.length) return null;
  return (
    <View style={{ gap: space.xs }}>
      {lines.map((line) => <Text key={line} style={{ ...type.subhead, color: c.textSecondary }}>{line}</Text>)}
    </View>
  );
}

/** A tense's table on one of the learner's verbs, and another with a tap. Nothing for a tense with no table of persons, or before a verb has one. */
export function TenseOnYours({ language, tense, notes, studied }: { language: Language; tense: string; notes: readonly Note[]; studied: ReadonlySet<string> }) {
  const [turn, setTurn] = useState(0);
  const found = useMemo(() => verbTables(notes, studied, language, tense), [notes, studied, language, tense]);
  if (!found) return null;
  return (
    <Section title="On your words">
      <VerbTable language={language} shape={found.shape} verb={found.verbs[turn % found.verbs.length]} />
      {found.verbs.length > 1 ? <TextButton label="Show another word" icon="arrow.triangle.2.circlepath" onPress={() => setTurn((t) => t + 1)} style={{ alignSelf: 'flex-start' }} /> : null}
    </Section>
  );
}

/** The words of a Which word fits set, each with its rule and a few of its sentences. Its card's lesson too (SkillContrastLesson.tsx), which leaves out the sentences `asked` next, and has each one's romanization behind a tap. */
export function ContrastWords({ language, set, asked, romanized, onPlay }: { language: Language; set: string; asked?: readonly number[]; romanized?: boolean; onPlay: OnPlay }) {
  const c = useTheme();
  const speaker = speakerPref.use();
  return (
    <>
      {contrastWords(set, speaker ?? null, asked).map(({ word, sentences }) => (
        <View key={word.word} style={{ gap: space.s }}>
          <Text accessibilityRole="header" accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.title, color: c.accentInk }}>{shownStress(language, word.word)}</Text>
          <Text style={{ ...type.body, color: c.text }}>{shownStress(language, word.rule)}</Text>
          <Group>
            {sentences.map((s, i) => (
              <BookRow key={s.filled} first={i === 0} right={<PlayPill label={`Play "${s.filled}"`} onPlay={() => onPlay(s.filled, language)} />}>
                <BookSentence language={language} before={s.before} marked={s.fill} after={s.after} english={s.english} roman={romanized ? s.roman : undefined} />
              </BookRow>
            ))}
          </Group>
        </View>
      ))}
    </>
  );
}

/** The last line of the learner's that was corrected on this point (Situations, Sentences, One-minute talk, Replying cards, the journal). */
export function WhereYouSlipped({ language, point }: { language: Language; point: string }) {
  const c = useTheme();
  const slip = correctedPoints(language).find((p) => p.point === point);
  if (!slip) return null;
  return (
    <Section title="Where you slipped">
      <CorrectionLines language={language} written={slip.written} corrected={slip.corrected} />
      <Text style={{ ...type.footnote, color: c.textSecondary }}>{new Date(slip.at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</Text>
    </Section>
  );
}

/** How the learner's other languages do what this page is about. A row opens the point there, where its page can be opened. */
export function OtherLanguages({ page, languages, readerOn }: { page: string; languages: ReadonlySet<Language>; readerOn: boolean }) {
  const c = useTheme();
  const router = useRouter();
  const rows = elsewhere(page, languages);
  if (!rows.length) return null;
  return (
    <Section title="In your other languages">
      <Group>
        {rows.map((r, i) => {
          const name = LANGUAGES[r.language].name;
          const { point } = r;
          return (
            <BookRow key={point ?? r.name} first={i === 0} accessibilityLabel={[`${name}: ${r.name}`, r.example, r.english, r.line].filter(Boolean).join('. ')} onPress={point && pageOpens(point, readerOn) ? () => router.push(pageRoute(point)) : undefined}>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{name}</Text>
              <Text accessibilityLanguage={LANGUAGES[r.language].speech} style={{ ...type.deckName, color: c.text }}>{shownStress(r.language, r.example)}</Text>
              {r.english ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{r.english}</Text> : null}
              <Text style={{ ...type.subhead, color: c.text }}>{shownStress(r.language, r.line)}</Text>
            </BookRow>
          );
        })}
      </Group>
    </Section>
  );
}
