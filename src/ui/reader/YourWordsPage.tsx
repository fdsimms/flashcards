import React, { useState } from 'react';
import { DEFAULT_LISTEN_COUNT, LISTEN_COUNTS, LISTEN_MIN, listenMinutes, listenSummary, type ListenCount } from '../../core/listenWords';
import { ApiError, type Api, type Language } from '../../reader/api';
import { View } from 'react-native';
import { Button, ErrorNote, Help, Loading, Select, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { useListenWords } from '../useListenWords';

const WORD_FIRST = 'Word first';
const MEANING_FIRST = 'Meaning first';
const lengthLabel = (n: ListenCount) => `Up to ${n} words`;

/**
  * Your words, on its own screen from the Listen tab's New lesson (docs/read-and-listen/architecture.md,
 * "Your words"): the deck's words due today, then the ones started in the last two weeks, made into
 * a lesson to hear with the screen locked. Each word, a pause to recall it, its meaning and an
 * example; or Meaning first. Asked for here and made in the background like any lesson, then in the
 * list to play. Nothing here rates or changes a card.
 */
export function YourWordsPage({ api, language, deck, narrator, particle, onMade }: {
  api: Api;
  language: Language;
  /** The language's deck (Read & Listen's setting), which the words come from. */
  deck: string;
  narrator?: string;
  particle?: 'khrap' | 'kha';
  onMade: () => Promise<unknown>;
}) {
  const c = useTheme();
  const [count, setCount] = useState<ListenCount>(DEFAULT_LISTEN_COUNT);
  const [meaningFirst, setMeaningFirst] = useState(false);
  const { words, reload } = useListenWords(deck, count);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
    if (!words) return <Loading />;
  if (words.length < LISTEN_MIN) return <Help>{`Fewer than ${LISTEN_MIN} words are due today or started in the last two weeks.`}</Help>;

  const make = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.makeYourWords(language, words, meaningFirst, narrator, particle);
      await onMade();
      reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't ask for the lesson. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const order = meaningFirst ? MEANING_FIRST : WORD_FIRST;
  return (
        <View style={{ gap: space.m }}>
      <Text style={{ ...type.body, color: c.text }}>
        {`${words.length} ${words.length === 1 ? 'word' : 'words'}: ${listenSummary(words)}. The lesson takes about ${listenMinutes(words)} min.`}
      </Text>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>
        {meaningFirst ? 'Each meaning in English, a pause to say the word, then the word and an example.' : 'Each word, a pause to recall it, then its meaning and an example.'}
      </Text>
      <Select label="Order" options={[WORD_FIRST, MEANING_FIRST]} value={order} onChange={(v) => setMeaningFirst(v === MEANING_FIRST)} />
      <Select
        label="Length"
        options={LISTEN_COUNTS.map(lengthLabel)}
        value={lengthLabel(count)}
        onChange={(v) => setCount(LISTEN_COUNTS.find((n) => lengthLabel(n) === v) ?? DEFAULT_LISTEN_COUNT)}
      />
      <Button label="Make lesson from my due words" onPress={make} busy={busy} />
            {error ? <ErrorNote message={error} /> : null}
    </View>
  );
}
