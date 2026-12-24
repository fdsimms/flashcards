import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { grammarPoint } from '../core/grammar';
import type { GrammarExample } from '../reader/api';
import { exampleSource } from '../reader/grammar';
import { bookPage } from '../tools/grammarBook/book';
import { useApp } from '../ui/AppContext';
import { BookPoint } from '../ui/grammarBook/BookPoint';
import { OnTable } from '../ui/look';
import { ReadGrammarPoint } from '../ui/reader/ReadGrammarPoint';
import { useGrammarGlossing } from '../ui/useGrammarGlossing';

/** A grammar point's page, for the point named by the `id` parameter (docs/grammar.md, step 4). In a language with a grammar book it opens with Read & Listen off too. */
export default function ReadGrammarPointRoute() {
  const router = useRouter();
  const { repo, reader } = useApp();
  const { id } = useLocalSearchParams<{ id: string }>();
  // A tapped word in the explanation: played, or added to its language's deck as the reader's words are.
  const glossing = useGrammarGlossing();
  // What the page reads from the phone: notes and Forms practice, and when Not yet was chosen.
  const practice = useMemo(() => ({
    load: async () => {
      const [notes, records, dismissed, drills] = await Promise.all([
        repo.listNotes(), repo.listPractice(), repo.grammarHintsDismissed(), repo.listGrammarAnswers(),
      ]);
      return { notes, practice: records, dismissed, drills };
    },
    saveDismissed: (dismissed: Record<string, string>) => repo.saveGrammarHintsDismissed(dismissed),
  }), [repo]);
  const book = bookPage(id);
  if (!reader.api && !book) return <Redirect href="/read-settings" />;
  const language = grammarPoint(id)?.language;
  // `decks` is missing from a server older than the deck setting.
  const deck = language && reader.settings?.decks ? reader.settings.decks[language] ?? null : null;
  const page = {
    api: reader.api,
    glossing,
    practice,
    id,
    dayStartsAtHour: reader.dayStartsAtHour,
    practiceDeck: deck,
    onPracticeForms: (practiceDeck: string, groups: string[]) => router.push({ pathname: '/forms-practice', params: { deck: practiceDeck, groups: JSON.stringify(groups) } }),
    onDrill: (point: string) => router.push({ pathname: '/tool', params: { id: 'grammar', points: JSON.stringify([point]) } }),
    onLesson: (point: string) => router.push({ pathname: '/read-grammar-lesson', params: { id: point } }),
    onOpenText: (example: GrammarExample) => router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'past', text: exampleSource(example) }) } }),
  };
  return <OnTable>{book ? <BookPoint language={book.language} {...page} /> : <ReadGrammarPoint {...page} />}</OnTable>;
}
