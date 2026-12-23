import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SENTENCE_WORD_DAYS } from '../core/progress';
import { ENGLISH_NOUN_TAG_PREFIX, ENGLISH_NOUNS } from '../tools/englishNouns';
import { CATEGORY_LABELS, CATEGORY_TAG_PREFIX, categoryTag, FRAME_CATEGORIES, framesIn, MIN_FILLERS, NO_CATEGORY } from '../tools/frames';
import { frameWordCounts, languageOfDeck, type FrameWordCounts } from '../tools/skills';
import { useApp } from './AppContext';
import { Card, Group, Help, NavRow, Screen, Section, SECTION_GAP, Text } from './kit';
import { WorkingLine } from './WorkingMark';
import { hairline, readable, space, type, useTheme } from './theme';

/** How many untagged words a list shows. */
const SHOWN = 60;

function WordList({ words }: { words: FrameWordCounts['untagged'] }) {
  const c = useTheme();
  return (
    <Card style={{ gap: 0, paddingVertical: space.xs }}>
      {words.slice(0, SHOWN).map((w, i) => (
        <Text key={w.id} selectable style={{ ...type.body, color: c.text, paddingVertical: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}>{w.text}</Text>
      ))}
      {words.length > SHOWN ? <Text style={{ ...type.footnote, color: c.textSecondary, paddingVertical: space.s }}>{`and ${words.length - SHOWN} more`}</Text> : null}
    </Card>
  );
}

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Words for frames, from the Sentence frames screen: for each kind of word a frame's slot takes, how many words
 * the deck has tagged with it and how many of those are known (`SENTENCE_WORD_DAYS`), which is what a frame
 * counts. Then the nouns and verbs nobody has tagged yet, and the nouns with no `en::` tag, neither of which a frame uses
 * (`frameWordCounts`).
 */
export function FrameWords({ deck }: { deck: string }) {
  const c = useTheme();
  const { repo, undo } = useApp();
  const found = useMemo(() => languageOfDeck(deck), [deck]);
  const [counts, setCounts] = useState<FrameWordCounts | undefined>();
  const [showList, setShowList] = useState(false);
  const [showUnlabeled, setShowUnlabeled] = useState(false);
  useEffect(() => {
    if (!found) return undefined;
    let live = true;
    Promise.all([repo.listNotes(), repo.listCards()])
      .then(([notes, cards]) => { if (live) setCounts(frameWordCounts(notes, cards, deck)); })
      .catch(() => { if (live) setCounts(undefined); });
    return () => { live = false; };
  }, [repo, deck, found, undo.version]);
  const frames = useMemo(() => (found ? framesIn(found.language) : []), [found]);
  return (
    <Screen title="Words for frames" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        {!found ? (
          <Card><Help>{"This deck's name doesn't say which language it's in."}</Help></Card>
        ) : !counts ? (
          <WorkingLine text="Counting words" />
        ) : (
          <>
            <Section title="Words by kind" footer={<Help>{`A frame starts once you know ${MIN_FILLERS} words of a kind it takes. A word is known once its next review is ${SENTENCE_WORD_DAYS} or more days away. Tag a word with the kind, such as ${categoryTag('place')}, in its note's tags.`}</Help>}>
              <Card style={{ gap: 0, paddingVertical: space.xs }}>
                {FRAME_CATEGORIES.map((cat, i) => {
                  const n = counts.byCategory[cat];
                  const takes = frames.filter((f) => !f.pattern.names && f.slot.includes(cat)).length;
                  return (
                    <View key={cat} accessible accessibilityLabel={`${capitalized(CATEGORY_LABELS[cat])}. ${n.known} known of ${n.tagged} tagged. Used by ${takes} frames.`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}>
                      <View style={{ flex: 1, gap: space.xs }}>
                        <Text style={{ ...type.body, color: c.text }}>{capitalized(CATEGORY_LABELS[cat])}</Text>
                        <Text style={{ ...type.footnote, color: c.textSecondary }}>{takes ? `Used by ${takes} ${takes === 1 ? 'frame' : 'frames'}` : 'No frame uses it yet'}</Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: space.xs }}>
                        <Text style={{ ...type.headline, color: n.known >= MIN_FILLERS ? c.goodInk : c.warningInk, fontVariant: ['tabular-nums'] }}>{n.known}</Text>
                        <Text style={{ ...type.footnote, color: c.textSecondary }}>{`of ${n.tagged} tagged`}</Text>
                      </View>
                    </View>
                  );
                })}
              </Card>
            </Section>
            <Section footer={<Help>{`Words marked ${CATEGORY_TAG_PREFIX}${NO_CATEGORY} are left out on purpose. A noun or verb with no cat:: tag has not been looked at yet. New words from Read & Listen get a suggested kind when you add them.`}</Help>}>
              <Group>
                <NavRow
                  first
                  label={`${counts.untagged.length} ${counts.untagged.length === 1 ? 'noun or verb has' : 'nouns and verbs have'} no kind`}
                  detail={counts.none ? `${counts.none} more are marked none` : undefined}
                  onPress={() => setShowList((s) => !s)}
                  disabled={!counts.untagged.length}
                />
              </Group>
              {showList ? <WordList words={counts.untagged} /> : null}
            </Section>
            <Section footer={<Help>{`A frame puts a noun into an English sentence, so it uses one only once its note says which kind it is: ${ENGLISH_NOUNS.map((n) => `${ENGLISH_NOUN_TAG_PREFIX}${n}`).join(', ')}.`}</Help>}>
              <Group>
                <NavRow
                  first
                  label={`${counts.unlabeled.length} ${counts.unlabeled.length === 1 ? 'noun needs' : 'nouns need'} an English noun tag`}
                  onPress={() => setShowUnlabeled((v) => !v)}
                  disabled={!counts.unlabeled.length}
                />
              </Group>
              {showUnlabeled ? <WordList words={counts.unlabeled} /> : null}
            </Section>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
