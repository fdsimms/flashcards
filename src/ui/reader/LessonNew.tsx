import React, { useState } from 'react';
import { ScrollView } from 'react-native';
import { ApiError, type Api, type Language, type LessonReview } from '../../reader/api';
import type { Particle } from '../../reader/lessons';
import { Screen } from '../kit';
import { readable, space } from '../theme';
import { LessonReviewPage } from './LessonReviewPage';
import { LessonTopicPage } from './LessonTopicPage';
import { YourWordsPage } from './YourWordsPage';

export type NewLessonKind = 'review' | 'words' | 'topic';

const TITLES: Record<NewLessonKind, string> = { review: 'Review', words: 'Your words', topic: 'Lesson on a topic' };

/**
 * One of the Listen tab's New lesson cards, opened (the `lesson-new` route): the review on offer, Your words, or
 * a lesson on a topic, each with its choices and its button. Once the lesson is asked for, `onMade` goes back to
 * the list, which shows it being made.
 */
export function LessonNew({ api, kind, language, review, deck, narrator, particle, onMade }: {
  api: Api;
  kind: NewLessonKind;
  language: Language;
  /** The review on offer, as the list read it (kind 'review'). */
  review: LessonReview | null;
  /** The language's deck, which Your words picks from (kind 'words'). */
  deck: string | undefined;
  narrator: string;
  particle: Particle;
  onMade: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const thai = language === 'th' ? particle : undefined;

  const makeReview = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.makeReview(language, narrator || undefined, thai);
      onMade();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't ask for the review. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title={TITLES[kind]} largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
        {kind === 'review' && review ? <LessonReviewPage review={review} onMake={makeReview} busy={busy} error={error} /> : null}
        {kind === 'words' && deck ? (
          <YourWordsPage api={api} language={language} deck={deck} narrator={narrator || undefined} particle={thai} onMade={async () => onMade()} />
        ) : null}
        {kind === 'topic' ? <LessonTopicPage api={api} language={language} narrator={narrator} particle={particle} onMade={onMade} /> : null}
      </ScrollView>
    </Screen>
  );
}
