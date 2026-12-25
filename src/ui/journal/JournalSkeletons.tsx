import React from 'react';
import { ghostWords, nothing } from '../../core/ghost';
import type { JournalCheck, JournalHome, JournalKind, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { Ghost } from '../Ghost';
import { JournalCorrections } from './JournalParts';

/** Kinds of mistake for the journal's lists to be drawn from while they load, the most frequent first. */
export const sampleKinds = (language: Language, count: number): JournalKind[] => [12, 9, 15, 7, 11].slice(0, count).map((n, i) => ({
  group: String(i), kind: 'other', name: ghostWords(n), point: 'sample', has_card: false, count: 5 - i, was: '', now: '',
  written: ghostWords(n * 2, language), corrected: ghostWords(n * 2 + 1, language), note: ghostWords(n * 5), source: 'journal', at: new Date(0).toISOString(),
}));

/** The journal's first page: the day's idea, the mistakes made most and a few entries. */
export const sampleHome = (language: Language): JournalHome => ({
  idea: { prompt: ghostWords(58), words: [6, 8, 5].map((n) => ({ word: ghostWords(n, language), meaning: '' })) },
  kinds: sampleKinds(language, 3),
  entries: [30, 24, 36, 28].map((n, id) => ({ id, prompt: '', text: ghostWords(n, language), created_at: new Date(0).toISOString(), sentences: 3, fixed: 2 })),
  checks: true,
});

/** An entry of a few sentences, each with something to put right. */
const sampleCheck = (language: Language): JournalCheck => ({
  verdict: 'almost',
  filled: [],
  sentences: [34, 48, 28].map((n, i) => ({
    written: ghostWords(n, language), verdict: 'almost', corrected: ghostWords(n + 2, language), english: ghostWords(n),
    mistakes: i === 1 ? [] : [{ was: '', now: '', kind: 'other', name: ghostWords(10), case: null, governor: null, note: ghostWords(60), hint: '' }],
  })),
});

/** A kept entry's corrections while it's opened. */
export function JournalEntrySkeleton({ language }: { language: Language }) {
  return <Ghost><JournalCorrections language={language} lang={LANGUAGES[language].speech} check={sampleCheck(language)} onPlay={nothing} onKind={nothing} /></Ghost>;
}
