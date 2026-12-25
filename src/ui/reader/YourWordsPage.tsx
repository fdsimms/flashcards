import React, { useState } from 'react';
import { DEFAULT_LISTEN_COUNT, LISTEN_COUNTS, LISTEN_MIN, listenMinutes, type ListenCount } from '../../core/listenWords';
import { ApiError, type Api, type Language } from '../../reader/api';
import { View } from 'react-native';
import { CardFigures } from '../CardFigures';
import { CardStack } from '../CardPile';
import { Form, Unread } from '../Ghost';
import { Button, CheckRow, ErrorNote, Group, Help, Screen, Section, SECTION_GAP, Text } from '../kit';
import { sheetFooter, SheetScroll } from '../SheetScroll';
import { space, type, usePaper } from '../theme';
import { useListenWords } from '../useListenWords';

/**
 * Your words, on its own screen from the Listen tab's New lesson (docs/read-and-listen/architecture.md,
 * "Your words"): the deck's words due today, then the ones started in the last two weeks, made into
 * a lesson to hear with the screen locked. Each word, a pause to recall it, its meaning and an
 * example; or Meaning first. Asked for here and made in the background like any lesson, then in the
 * list to play. Nothing here rates or changes a card.
 */
export function YourWordsPage({ title, api, language, deck, narrator, particle, onMade }: {
  title: string;
  api: Api;
  language: Language;
  /** The language's deck (Read & Listen's setting), which the words come from. */
  deck: string;
  narrator?: string;
  particle?: 'khrap' | 'kha';
  onMade: () => Promise<unknown>;
}) {
  const c = usePaper();
  const [count, setCount] = useState<ListenCount>(DEFAULT_LISTEN_COUNT);
  const [meaningFirst, setMeaningFirst] = useState(false);
  const { words, reload } = useListenWords(deck, count);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (words && words.length < LISTEN_MIN) {
    return <Screen title={title}><SheetScroll><Help>{`Fewer than ${LISTEN_MIN} words are due today or started in the last two weeks.`}</Help></SheetScroll></Screen>;
  }

  const make = async () => {
    if (busy || !words) return;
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

  const due = words ? words.filter((w) => w.why === 'due').length : 12;
  const started = words ? words.length - due : 8;
  const minutes = words ? listenMinutes(words) : 10;
  const length = `${due + started} words, about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`;
  return (
    <Screen title={title} {...sheetFooter(c, <Button label="Make lesson from my due words" onPress={make} busy={busy} disabled={!words} />)}>
      <SheetScroll
        gap={SECTION_GAP}
        top={(
          <CardStack>
            <Form loading={!words} gap={0}>
            <View style={{ gap: space.m }}>
              <CardFigures
                spoken={`${due} due today, ${started} started in the last two weeks`}
                figures={[{ value: due, label: 'due today', color: c.countDue }, { value: started, label: 'started in the last two weeks', color: c.countNew }]}
              />
              <Unread><Text style={{ ...type.subhead, fontWeight: '600', color: c.text, textAlign: 'center' }}>{length}</Text></Unread>
            </View>
            </Form>
          </CardStack>
        )}
      >
        {error ? <ErrorNote message={error} /> : null}
        <Section title="Order" footer={<Help>{meaningFirst ? 'Each meaning in English, a pause to say the word, then the word and an example.' : 'Each word, a pause to recall it, then its meaning and an example.'}</Help>}>
          <Group accessibilityRole="radiogroup">
            <CheckRow first label="Word first" selected={!meaningFirst} onPress={() => setMeaningFirst(false)} />
            <CheckRow label="Meaning first" selected={meaningFirst} onPress={() => setMeaningFirst(true)} />
          </Group>
        </Section>
        <Section title="Length">
          <Group accessibilityRole="radiogroup">
            {LISTEN_COUNTS.map((n, i) => <CheckRow key={n} first={i === 0} label={`Up to ${n} words`} selected={count === n} onPress={() => setCount(n)} />)}
          </Group>
        </Section>
      </SheetScroll>
    </Screen>
  );
}
