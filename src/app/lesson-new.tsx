import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import type { Language, LessonReview } from '../reader/api';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { LessonNew, type NewLessonKind } from '../ui/reader/LessonNew';
import { useNarrator } from '../ui/useNarrator';
import { useParticle } from '../ui/useParticle';

/** A new audio lesson from the Listen tab: `kind` is review, words or topic, `review` the review on offer as the list read it. */
export default function LessonNewRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const narrator = useNarrator();
  const particle = useParticle();
  const { kind, language, review: raw } = useLocalSearchParams<{ kind?: string; language?: string; review?: string }>();
  const review = useMemo(() => {
    try { return raw ? (JSON.parse(raw) as LessonReview) : null; } catch { return null; }
  }, [raw]);
  if (!reader.api || !language || (kind !== 'review' && kind !== 'words' && kind !== 'topic')) return <Redirect href="/lessons" />;
  const lang = language as Language;
  return (
    <OnTable><LessonNew
      api={reader.api}
      kind={kind as NewLessonKind}
      language={lang}
      review={review}
      deck={reader.settings?.decks?.[lang]}
      narrator={narrator}
      particle={particle}
      onMade={() => router.back()}
    /></OnTable>
  );
}
