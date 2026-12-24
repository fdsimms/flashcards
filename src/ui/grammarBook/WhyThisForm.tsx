import { useNavigation } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { grammarPointForForms } from '../../core/grammar';
import type { Language, Word } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { grammarBook } from '../../tools/grammarBook/book';
import { whyForm } from '../../tools/grammarBook/why';
import { SHEET_ROUTES } from '../homeButton';
import { Group, Section, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';
import { MarkedText, PageRow } from './BookRow';

/** What the grammar book says of a tapped word's form, read from the words of the sentence it's in (`sentence`), or its uses alone without one. */
function whyOf(language: Language, word: Word, sentence: readonly Word[] | undefined) {
  if (!word.form) return undefined;
  const at = sentence?.indexOf(word) ?? -1;
  const [words, index] = sentence && at >= 0 ? [sentence.map((w) => w.text), at] : [[word.text], 0];
  return whyForm(language, { form: word.form, word: word.text, sentence: words, at: index });
}

/** "Why this form?" on a tapped word's form sheet: what in its sentence puts it in that form, or what the form is for where the sentence doesn't say. Nothing for a language with no grammar book. */
export function WhyThisForm({ language, word, sentence }: { language: Language; word: Word; sentence?: readonly Word[] }) {
  const c = useTheme();
  const why = whyOf(language, word, sentence);
  if (!why?.reason && !why?.uses?.length) return null;
  return (
    <View style={{ gap: space.s, backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Why this form?</Text>
      {why.reason ? <MarkedText language={language} text={why.reason} /> : (
        <>
          <Text style={{ ...type.body, color: c.text }}>{"It's usually one of these:"}</Text>
          {why.uses?.map((u) => (
            <View key={u.what}>
              <Text style={{ ...type.body, color: c.text }}>{u.what}</Text>
              <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.body, color: c.accentInk }}>{u.text}</Text>
            </View>
          ))}
        </>
      )}
    </View>
  );
}

/** The pages about a tapped word's form, each opened once the form sheet (`onClose`) is out of the way. */
export function FormPages({ language, word, sentence, onClose }: { language: Language; word: Word; sentence?: readonly Word[]; onClose: () => void }) {
  // A page pushed from a screen that is itself a sheet (a journal entry, Look up) isn't reliably shown, so there's no way to one there.
  const routes = useNavigation().getState()?.routes ?? [];
  if (!word.form || SHEET_ROUTES.includes(routes[routes.length - 1]?.name ?? '')) return null;
  const inBook = !!grammarBook(language);
  const point = grammarPointForForms(language, word.form.id);
  const pages = inBook ? whyOf(language, word, sentence)?.pages ?? [] : point ? [point] : [];
  if (!pages.length) return null;
  return (
    <Section title={inBook ? 'In the grammar book' : 'Grammar'}>
      <Group>{pages.map((p, i) => <PageRow key={p.id} first={i === 0} id={p.id} name={p.name} note={p.note} onOpen={onClose} />)}</Group>
    </Section>
  );
}
