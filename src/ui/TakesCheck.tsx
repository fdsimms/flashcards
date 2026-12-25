import React, { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { saveTakesCheck } from '../anki/takesCards';
import { failureText } from '../core/failure';
import { ghostWords, nothing } from '../core/ghost';
import type { Note } from '../core/types';
import { takesCardOf, takesSegments, takesWord, uncheckedTakes, type TakesSentence } from '../tools/takesCards';
import { useApp } from './AppContext';
import { Form, Ghost, Unread } from './Ghost';
import { haptic } from './haptics';
import { HoverPressable } from './hover';
import { Button, EmptyState, Group, Help, Icon, Loading, Screen, Section, SECTION_GAP, Text } from './kit';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { hairline, space, type, usePaper } from './theme';

/** Words shown at a time, so a check is a few minutes and not every sentence Claude has written. */
const AT_ONCE = 10;

interface Waiting { note: Note; entry: string; takes: string; sentences: TakesSentence[] }

/** Words with two sentences each, to stand in for the ones to check while they're read. */
const SAMPLE_WAITING: Waiting[] = [6, 9, 7, 8].map((n) => ({
  note: { id: String(n), deck: '', model: '', fields: {}, tags: [] }, entry: ghostWords(n), takes: ghostWords(9),
  sentences: [26, 32].map((length) => ({ english: ghostWords(length), html: ghostWords(length - 4) })),
}));

/**
 * The sentences Claude wrote for words that take a case or a preposition (src/tools/takesCards.ts), each ticked until the
 * learner unticks it. Add saves the ticked ones (`saveTakesCheck`); nothing reaches review before that.
 */
export function TakesCheck({ deck, onDone }: { deck: string; onDone: () => void }) {
  const c = usePaper();
  const { repo, refresh } = useApp();
  const [waiting, setWaiting] = useState<Waiting[]>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  const [off, setOff] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  useEffect(() => {
    let live = true;
    setLoadError(null);
    repo.listNotes().then((notes) => {
      if (!live) return;
      const byId = new Map(notes.map((n) => [n.id, n]));
      setWaiting(uncheckedTakes(notes, deck).slice(0, AT_ONCE).map(({ note, sentences }) => {
        const wordId = takesCardOf(note.tags)!.wordNoteId;
        const word = takesWord(byId.get(wordId));
        return { note, sentences, entry: word?.entry ?? '', takes: word?.takes ?? '' };
      }));
    }).catch((e) => { if (live) setLoadError(failureText(e, { what: "Couldn't load the sentences.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, deck, loads]);

  const key = (noteId: string, i: number) => `${noteId}:${i}`;
  const toggle = (k: string) => {
    haptic.select();
    setOff((prev) => { const next = new Set(prev); if (!next.delete(k)) next.add(k); return next; });
  };
  const kept = (w: Waiting) => w.sentences.filter((_, i) => !off.has(key(w.note.id, i)));
  const loading = !waiting && !loadError;
  const shown = loading ? SAMPLE_WAITING : waiting;
  const adding = waiting?.filter((w) => kept(w).length).length ?? 0;

  const save = async () => {
    if (!waiting?.length || busy.current) return;
    busy.current = true;
    setSaving(true);
    try {
      await saveTakesCheck(repo, waiting.map((w) => ({ note: w.note, keep: kept(w) })));
      await refresh();
      haptic.success();
      onDone();
    } catch (e) {
      Alert.alert("Couldn't save these sentences", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };

  return (
    <Screen
      title="Check sentences"
      largeTitle={false}
      {...sheetFooter(c, loading ? (
        <Ghost quiet><Button unread label="Add 10 cards" onPress={nothing} /></Ghost>
      ) : waiting?.length ? (
        <Button label={adding ? `Add ${adding} ${adding === 1 ? 'card' : 'cards'}` : 'Remove these sentences'} busy={saving} onPress={() => void save()} />
      ) : null)}
    >
      <SheetScroll gap={SECTION_GAP}>
        {!waiting && loadError ? <Loading error={loadError} onRetry={() => setLoads((n) => n + 1)} /> : null}
        {waiting && !waiting.length ? <EmptyState icon="checkmark.circle" title="Nothing to check" /> : null}
        {shown?.length ? <Help>Untick any sentence that looks wrong or doesn't use what the word takes. A word with nothing ticked gets no card.</Help> : null}
        <Form loading={loading} gap={SECTION_GAP}>
        {shown?.map((w) => (
          <Section key={w.note.id} title={w.entry} unread={loading} footer={w.takes ? <Unread><Help>{`Takes ${w.takes}`}</Help></Unread> : undefined}>
            <Group>
              <Unread>
              {w.sentences.map((s, i) => {
                const k = key(w.note.id, i);
                const on = !off.has(k);
                return (
                  <HoverPressable key={k} accessibilityRole="checkbox" accessibilityState={{ checked: on }} onPress={() => toggle(k)} style={{ flexDirection: 'row', gap: space.m, padding: space.l, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}>
                    <Icon name={on ? 'checkmark.circle.fill' : 'circle'} size={22} color={on ? c.accent : c.textTertiary} />
                    <View style={{ flex: 1, gap: space.xs }}>
                      <Text style={{ ...type.body, color: c.text }}>{s.english}</Text>
                      <Text style={{ ...type.body, color: c.textSecondary }}>
                        {takesSegments(s.html).map((part, j) => <Text key={j} style={part.marked ? { color: c.accentInk } : undefined}>{part.text}</Text>)}
                      </Text>
                    </View>
                  </HoverPressable>
                );
              })}
              </Unread>
            </Group>
          </Section>
        ))}
        </Form>
      </SheetScroll>
    </Screen>
  );
}
