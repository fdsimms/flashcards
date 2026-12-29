import React from 'react';
import { View } from 'react-native';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { tenseUse, type GroupLesson } from '../tools/conjugationTables';
import type { OwnVerb } from '../tools/verbOnItsOwn';
import { groupTitle, tableTitle, wholeEndings } from '../tools/verbTables';
import { GroupTable, OwnVerbTable } from './ConjugationTable';
import { SectionTitle, Tag, Text, TextButton } from './kit';
import { GrammarExplanation, type ExplanationGlossing } from './reader/GrammarExplanation';
import { space, type, useTheme } from './theme';

/** What a card shows of its verbs before it asks for them (verbTeaching.ts): a group's rule and table, or a verb learned on its own. */

/** What a lesson is on. Held back at the largest text sizes, where "Prepositional" alone is wider than the screen and would break. */
export function LessonTitle({ title, speech }: { title: string; /** The title is in the language itself. */ speech?: string }) {
  const c = useTheme();
  return <Text accessibilityRole="header" accessibilityLanguage={speech} maxFontSizeMultiplier={1.3} style={{ ...type.largeTitle, color: c.text }}>{wholeEndings(title)}</Text>;
}

function LessonHead({ language, title, sub, speech }: { language: Language; title: string; sub?: string; speech?: string }) {
  const c = useTheme();
  return (
    <>
      <View style={{ flexDirection: 'row' }}>
        {/* The lesson is drawn outside SwipeCard, so has no language pill: its tag names the language. */}
        <Tag text={`${LANGUAGES[language].name} grammar`} color={c.countNew} fill={c.countNewFill} icon="text.book.closed" />
      </View>
      <View>
        <LessonTitle title={title} speech={speech} />
        {sub ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{sub}</Text> : null}
      </View>
    </>
  );
}

/** A verb group's lesson, before its practice: the rule, then its verb beside the ones known. A tense's first group says what the tense is for. */
export function VerbGroupLesson({ language, lesson, glossing }: { language: Language; lesson: GroupLesson; glossing?: ExplanationGlossing }) {
  const c = useTheme();
  const use = tenseUse(lesson, language);
  return (
    <View style={{ alignSelf: 'stretch', gap: space.m }}>
      <LessonHead language={language} title={groupTitle(language, lesson.tense, lesson.group)} />
      <SectionTitle>How it works</SectionTitle>
      {use ? <GrammarExplanation language={language} explanation={use.text} page={use.page} glossing={glossing} /> : null}
      <Text selectable style={{ ...type.body, color: c.text }}>{wholeEndings(lesson.group.rule)}</Text>
      {use?.after ? <GrammarExplanation language={language} explanation={use.after} page={use.page} glossing={glossing} /> : null}
      <SectionTitle>The forms</SectionTitle>
      <GroupTable language={language} lesson={lesson} />
    </View>
  );
}

/** The table on a grammar point's or a frame's own lesson, with the way into practicing it again. */
export function VerbGroupSection({ language, lesson, onPractice }: { language: Language; lesson: GroupLesson; onPractice: () => void }) {
  const c = useTheme();
  return (
    <>
      <SectionTitle>{lesson.group.name ? wholeEndings(groupTitle(language, lesson.tense, lesson.group)) : 'The forms'}</SectionTitle>
      {lesson.group.name ? <Text selectable style={{ ...type.body, color: c.text }}>{wholeEndings(lesson.group.rule)}</Text> : null}
      <GroupTable language={language} lesson={lesson} />
      <TextButton label="Practice the forms" onPress={onPractice} style={{ alignSelf: 'flex-start' }} />
    </>
  );
}

/** Verbs learned on their own, before the first questions about them. Usually one; a verb's own card can ask several tenses of it. */
export function OwnVerbLesson({ language, verbs }: { language: Language; verbs: readonly OwnVerb[] }) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.m }}>
      {verbs.map((own, i) => {
        const same = i > 0 && verbs[i - 1].verb.noteId === own.verb.noteId;
        return (
          <React.Fragment key={`${own.verb.noteId}|${own.tense}`}>
            {same ? null : <LessonHead language={language} title={own.verb.entry} sub={own.verb.meaning} speech={speech} />}
            {own.lines.filter((line) => !same || !verbs[i - 1].lines.includes(line)).map((line) => <Text key={line} selectable style={{ ...type.body, color: c.text }}>{wholeEndings(line)}</Text>)}
            <SectionTitle>{tableTitle(language, own.tense)}</SectionTitle>
            <OwnVerbTable language={language} own={own} />
            {own.unusual.size ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{wholeEndings(`In gold: forms the ${own.ending ?? 'usual'} endings don't give you.`)}</Text> : null}
          </React.Fragment>
        );
      })}
    </View>
  );
}
