import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import { ApiError, type Api, type MarkedWord } from '../../reader/api';
import { ipaNote, meaningOf, wordStatus } from '../../reader/languages';
import { ReadKanji } from './ReadKanji';
import { ReadWordTitle } from './ReadWordTitle';
import { Ghost } from '../Ghost';
import { Button, EmptyState, ErrorNote, Help, Screen, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { hairline, space, type, useTheme } from '../theme';

/**
 * Every word marked unknown while reading, newest first, with its meaning, so they can be looked at
 * together. Clear takes a word off the list until it's marked again. Add to deck opens Franki's
 * note editor with the word filled in (the read-words route opens it): nothing reaches the deck
 * unless it's saved there. A word
 * saved there is cleared from the list. This screen writes nothing to the deck itself (CLAUDE.md,
 * Read & Listen).
 */
export function ReadWords({ api, mining }: {
  api: Api;
  /**
   * Present when words can be added to the deck: its name, how many more today, and what opens the
   * editor, resolving true once the note is saved.
   */
  mining?: { deck: string; onAdd: (word: MarkedWord) => Promise<boolean> };
}) {
  const [words, setWords] = useState<MarkedWord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setWords(await api.markedWords());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load your marked words.");
    }
  }, [api]);
  useEffect(() => { load(); }, [load]);

  const clear = async (word: string) => {
    const before = words;
    setWords((ws) => ws?.filter((w) => w.word !== word) ?? ws);
    try {
      await api.clearWord(word);
    } catch (e) {
      setWords(before);
      setError(e instanceof ApiError ? e.message : "Couldn't clear that word. Try again.");
    }
  };

  // Off the list once it's in the deck, as Clear does.
  const add = async (word: MarkedWord) => {
    if (mining && await mining.onAdd(word)) await clear(word.word);
  };

  return (
    <Screen title="Marked words">
      <SheetScroll refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
        {error ? <ErrorNote message={error} onRetry={load} /> : null}
        {words === null && !error ? (
          <Ghost>
            {[[8, 12], [6, 18], [10, 9], [7, 24], [9, 14], [6, 10]].map(([word, meaning], i) => (
              <MarkedRow key={i} first={i === 0} word={{ word: ghostWords(word), gloss: ghostWords(meaning), status: 'unknown', deck: false, times: 1, last_marked: '' }} onAdd={mining ? nothing : undefined} onClear={nothing} />
            ))}
          </Ghost>
        ) : null}
        {words !== null && words.length === 0 ? <EmptyState icon="bookmark" title="No marked words" body="While reading, tap a word and choose Mark as unknown." /> : null}
        {words !== null && words.length > 0 ? (
          <>
            <View>
              {words.map((w, i) => (
                <MarkedRow
                  key={w.word}
                  word={w}
                  first={i === 0}
                  onAdd={mining && !w.deck ? () => add(w) : undefined}
                  onClear={() => clear(w.word)}
                />
              ))}
            </View>
            {mining ? <Help>{`Add to deck opens a new note in "${mining.deck}" with the word and its meaning, to check before saving.`}</Help> : null}
            <Help>Clear a word once you've dealt with it. Adding one to the deck clears it too.</Help>
          </>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}

function MarkedRow({ word: w, first, onAdd, onClear }: { word: MarkedWord; first: boolean; onAdd?: () => void; onClear: () => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}>
      <View style={{ flex: 1, gap: space.xs }}>
        <ReadWordTitle text={w.word} pronunciation={w} titleStyle={{ fontWeight: '400' }} />
        {w.lemma ? <Text style={{ ...type.footnote, color: c.textSecondary }}>Dictionary form: {w.lemma}</Text> : null}
        <Text style={{ ...type.body, color: c.text }}>{meaningOf(w)}</Text>
        {w.kanji?.length ? <ReadKanji kanji={w.kanji} /> : null}
        <Text style={{ ...type.footnote, color: c.textSecondary }}>
          {wordStatus(w)}{w.times > 1 ? `. Marked ${w.times} times.` : ''}
        </Text>
        {ipaNote(w) ? <Text style={{ ...type.footnote, color: w.ipa_source === 'ai' ? c.warning : c.textSecondary }}>{ipaNote(w)}</Text> : null}
      </View>
      <View style={{ gap: space.s }}>
        {onAdd ? <Button size="small" label="Add to deck" accessibilityLabel={`Add ${w.word} to the deck`} onPress={onAdd} /> : null}
        <Button size="small" label="Clear" accessibilityLabel={`Clear ${w.word} from this list`} variant="secondary" onPress={onClear} />
      </View>
    </View>
  );
}
