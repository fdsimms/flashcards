import React, { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { READABLE_WIDTH } from '../core/wide';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { besidePart, endingPart, NOTHING, shownPart, type GroupLesson, type Part } from '../tools/conjugationTables';
import { columnsThatFit, lessonTable, type LessonTable } from '../tools/lessonTable';
import type { OwnVerb } from '../tools/verbOnItsOwn';
import type { TableShape, TableVerb } from '../tools/verbTables';
import { SectionTitle, Text } from './kit';
import { hairline, radius, smooth, space, type, useTheme } from './theme';

/** The width of a table's column of persons, shared with the fields under it (ConjugationPractice.tsx). It grows with the text, so "nosotros" stays whole. */
export const usePersonWidth = (): number => Math.round(92 * Math.min(1.6, Math.max(1, useWindowDimensions().fontScale)));
/** About how wide a letter of a form is, and of a row's name, before the system text size. */
const FORM_LETTER = 9.2;
const PERSON_LETTER = 8;
/** A row's name stops growing here, or "masculine" leaves a form no room at the largest text sizes. */
const HEAD_GROWS = 1.5;

/** A form with what matters in it in the accent color: its ending, or what its group changes. */
function Marked({ form, parts }: { form: string; parts: readonly Part[] }) {
  const c = useTheme();
  return (
    <>
      {parts.map((part, i) => <React.Fragment key={part.start}>{form.slice(parts[i - 1]?.end ?? 0, part.start)}<Text style={{ color: c.accentInk }}>{form.slice(part.start, part.end)}</Text></React.Fragment>)}
      {form.slice(parts.at(-1)?.end ?? 0)}
    </>
  );
}

/** One verb shown whole: a row per person, what changes from form to form in the accent color. `head` is left out where the verb is the page's title. */
export function VerbTable({ language, shape, verb, head = true, form }: { language: Language; shape: TableShape; verb: TableVerb; head?: boolean; /** How a form is drawn, in place of its ending picked out. */ form?: (label: string) => React.ReactNode }) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  const personWidth = usePersonWidth();
  return (
    <View>
      {head ? (
        <View style={{ paddingBottom: space.s }}>
          <Text accessibilityLanguage={speech} style={{ ...type.title, color: c.text }}>{verb.entry}</Text>
          {verb.meaning ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{verb.meaning}</Text> : null}
        </View>
      ) : null}
      <ColumnHeads columns={shape.columns} />
      {shape.rows.map((row) => (
        <View key={row.person} style={{ flexDirection: 'row', gap: space.s, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
          {row.person ? <Text style={{ ...type.subhead, color: c.textSecondary, width: personWidth }}>{row.person}</Text> : null}
          {row.labels.map((label) => (
            // One word shrinks to fit rather than break in the middle, at the largest text sizes.
            <Text key={label} selectable {...(verb.cells[label]?.[0].includes(' ') ? {} : { numberOfLines: 1, adjustsFontSizeToFit: true })} accessibilityLanguage={speech} style={{ ...type.headline, color: c.text, flex: 1 }}>
              {!verb.cells[label] ? null : form ? form(label) : <Marked form={verb.cells[label][0]} parts={[endingPart(verb, label)]} />}
            </Text>
          ))}
        </View>
      ))}
    </View>
  );
}

/** A verb learned on its own, the forms the usual endings don't give in the accent color. */
export function OwnVerbTable({ language, own }: { language: Language; own: OwnVerb }) {
  const c = useTheme();
  return <VerbTable language={language} shape={own.shape} verb={own.verb} head={false} form={(label) => <Text style={own.unusual.has(label) ? { color: c.accentInk } : undefined}>{own.verb.cells[label][0]}</Text>} />;
}

/** What a lesson is about, beside what's known where there's something to compare it with (`lessonTable`). */
export function GroupTable({ language, lesson }: { language: Language; lesson: GroupLesson }) {
  const { shape, shown } = lesson;
  const table = useMemo(() => lessonTable(language, lesson), [language, lesson]);
  if (table) return <SideBySide language={language} table={table} />;
  if (shape.rows.length === 1) return <OneFormTable language={language} lesson={lesson} />;
  return <VerbTable language={language} shape={shape} verb={shown[0]} form={(label) => <Marked form={shown[0].cells[label][0]} parts={[shownPart(language, lesson, 0, label)]} />} />;
}

/** What's known already beside what's new, whose column is the last and tinted (lessonTable.ts). */
function SideBySide({ language, table }: { language: Language; table: LessonTable }) {
  const c = useTheme();
  const window = useWindowDimensions();
  // Until it's laid out: the paper's margins and padding off the screen's width.
  const [width, setWidth] = useState(Math.min(window.width - space.s * 2, READABLE_WIDTH) - space.l * 2);
  const grow = window.fontScale;
  const headWidth = Math.min(width * 0.45, table.headLetters * PERSON_LETTER * Math.min(grow, HEAD_GROWS) + space.s);
  const shown = columnsThatFit(table, (width - headWidth) / (FORM_LETTER * grow));
  const speech = LANGUAGES[language].speech;
  const cell = { flex: 1, paddingLeft: space.s } as const;
  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {/* The new column, behind the rows: laid out as they are, so it's as wide as its cells. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }}>
        <View style={{ width: headWidth }} />
        {shown.slice(1).map((at) => <View key={at} style={{ flex: 1 }} />)}
        <View style={{ flex: 1, backgroundColor: c.accentFill, borderRadius: radius.m, ...smooth }} />
      </View>
      <View style={{ flexDirection: 'row', paddingVertical: space.s }}>
        <View style={{ width: headWidth }} />
        {shown.map((at, i) => {
          const { head, sub, spoken } = table.columns[at];
          return (
            <View key={head} style={cell}>
              {spoken
                ? <Text accessibilityLanguage={speech} style={{ ...type.headline, color: c.text }}>{head}</Text>
                : <Text numberOfLines={1} adjustsFontSizeToFit style={{ ...type.footnote, fontWeight: '600', color: i === shown.length - 1 ? c.text : c.textSecondary }}>{head}</Text>}
              {sub ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{sub}</Text> : null}
            </View>
          );
        })}
      </View>
      {table.rows.map((row) => (
        <View key={row.head} style={{ flexDirection: 'row', alignItems: 'baseline', paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
          <View style={{ width: headWidth }}>
            <Text accessibilityLabel={row.label} accessibilityLanguage={row.spoken ? speech : undefined} maxFontSizeMultiplier={HEAD_GROWS} style={{ ...type.subhead, color: c.textSecondary }}>{row.head}</Text>
            {row.sub ? <Text accessibilityLanguage={row.spoken ? undefined : speech} maxFontSizeMultiplier={HEAD_GROWS} style={{ ...type.footnote, color: c.textSecondary }}>{row.sub}</Text> : null}
          </View>
          {shown.map((at) => (
            <View key={at} style={cell}>
              {row.cells[at].map((line) => (
                <Text key={line.text} selectable {...(line.wraps ? {} : { numberOfLines: 1, adjustsFontSizeToFit: true })} accessibilityLanguage={speech} style={{ ...(line.noun ? type.footnote : type.callout), fontWeight: '600', color: line.noun ? c.textSecondary : c.text }}>
                  <Marked form={line.text} parts={line.parts} />
                </Text>
              ))}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

/** A tense of one form for everyone: a row for each verb, the new group's together on the tint. */
function OneFormTable({ language, lesson }: { language: Language; lesson: GroupLesson }) {
  const c = useTheme();
  const [label] = lesson.shape.rows[0].labels;
  const speech = LANGUAGES[language].speech;
  const row = (verb: TableVerb, part: Part, first: boolean) => (
    <View key={verb.entry} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m, paddingVertical: space.s, paddingHorizontal: space.m, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}>
      <View style={{ flex: 1 }}>
        <Text accessibilityLanguage={speech} style={{ ...type.body, color: c.text }}>{verb.entry}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{verb.meaning}</Text>
      </View>
      <Text selectable accessibilityLanguage={speech} style={{ ...type.headline, color: c.text, flex: 1 }}><Marked form={verb.cells[label][0]} parts={[part]} /></Text>
    </View>
  );
  return (
    <View style={{ gap: space.s }}>
      {lesson.beside.length ? <View>{lesson.beside.map((v, i) => row(v, lesson.cases ? besidePart(language, lesson, i, label) : NOTHING, i === 0))}</View> : null}
      <View style={{ backgroundColor: c.accentFill, borderRadius: radius.m, ...smooth }}>
        {lesson.shown.map((v, i) => row(v, shownPart(language, lesson, i, label), i === 0))}
      </View>
    </View>
  );
}

/** "Man" and "Woman" over a table's two columns; nothing over one. */
export function ColumnHeads({ columns }: { columns: readonly string[] }) {
  const personWidth = usePersonWidth();
  if (!columns.length) return null;
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <View style={{ width: personWidth }} />
      {columns.map((name) => <View key={name} style={{ flex: 1 }}><SectionTitle>{name}</SectionTitle></View>)}
    </View>
  );
}
