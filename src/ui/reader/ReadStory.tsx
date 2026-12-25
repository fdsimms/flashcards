import { Stack, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, RefreshControl, View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import { spokenLanguage } from '../../reader/languages';
import { ApiError, type Api, type GlossLanguage, type PastText, type StoryListItem, type Word } from '../../reader/api';
import { seasonName } from '../../reader/browse';
import { saidAs } from '../../reader/wordAudio';
import type { EpisodeOrder } from '../../reader/prefs';
import { MakingSteps } from '../MakingCard';
import { textSteps } from '../../reader/making';
import { episodeItem, episodeSections, orderSections, seasonOpen, seasonsFold, seasonSummary, storyAt, storyName, type EpisodeRow } from '../../reader/stories';
import { loadSeasonChoices, prefs, savePrefs, saveSeasonChoices } from '../../reader/storage';
import { Form, Ghost, Unread } from '../Ghost';
import { FoldRow } from './FoldRow';
import { sampleStory } from './sampleStory';
import { haptic } from '../haptics';
import { Button, Divider, ErrorNote, Group, Icon, NavRow, Screen, Text } from '../kit';
import { OnPaper } from '../look';
import { SheetScroll } from '../SheetScroll';
import { space, type, useTheme } from '../theme';
import { BookShape, useCoverColor } from './Cover';
import { PracticeWordRow } from './PracticeWordPill';
import { ReadSeasonHeader } from './ReadSeasonHeader';
import { ReadRecapRow } from './ReadRecap';
import { StorySoFar } from './ReadStorySoFar';
import { ReadStoryCharacters } from './ReadStoryCharacters';
import { GlossPopover, type Tapped } from './GlossPopover';
import { HoverPressable } from '../hover';
import { useQueueMenu } from '../useQueueMenu';

// While its next episode is being written, check back this often.
const POLL_MS = 10_000;

/**
 * One story's page (docs/read-and-listen/architecture.md, Stories, Browse): the series as a book on the table, with
 * its next episode to play. On the sheet, Last time, the story so far, its characters, and its episodes by season
 * (newest first unless the ••• menu says otherwise, and each season folds), read ones to read again. The ••• in the
 * header pins it to the top of the Read tab, ends it, or continues an ended one.
 */
export function ReadStory({ api, storyId, language, onOpen, onReadAgain, onPlayWord }: {
  api: Api;
  storyId: number;
  language: GlossLanguage;
  /** Opens the episode waiting to be read. */
  onOpen: (textId: number) => void;
  /** Opens an episode already read, to read or listen to again. */
  onReadAgain: (text: PastText) => void;
  onPlayWord: (word: string, language: GlossLanguage, say?: string) => void;
}) {
  const [story, setStory] = useState<StoryListItem | null>(null);
  const [read, setRead] = useState<PastText[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [tapped, setTapped] = useState<Tapped | null>(null);
  const color = useCoverColor(`story:${storyId}`);
  const queueMenu = useQueueMenu();
  const [order, setOrder] = useState<EpisodeOrder>(() => prefs().episodeOrder);
  // The seasons the reader opened or closed; the rest follow the default (the latest is open).
  const [chosen, setChosen] = useState<Record<number, boolean>>({});
  useEffect(() => {
    let current = true;
    loadSeasonChoices(storyId).then((saved) => { if (current) setChosen((now) => ({ ...saved, ...now })); });
    return () => { current = false; };
  }, [storyId]);

  const load = useCallback(async () => {
    try {
      const [found, episodes] = await Promise.all([api.story(storyId), api.pastTexts(storyId)]);
      setStory(found);
      setRead(episodes);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load this series. Pull down to try again.");
    }
  }, [api, storyId]);
  // On focus too: reading its episode changes what's next.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (!story?.writing) return;
    const id = setTimeout(load, POLL_MS);
    return () => clearTimeout(id);
  }, [story, load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const change = async (send: () => Promise<void>, failed: string) => {
    setError(null);
    try {
      await send();
      haptic.tap();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : failed);
    }
    load();
  };

  const chooseOrder = (next: EpisodeOrder) => {
    setOrder(next);
    savePrefs({ episodeOrder: next });
  };
  const name = story ? storyName(story) : 'Series';
  const end = () => Alert.alert(`End "${name}"?`, 'No more episodes are written. The ones you have stay on this page, and you can continue it later.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'End series', style: 'destructive', onPress: () => change(() => api.endStory(storyId), "Couldn't end this series. Try again.") },
  ]);

  const sections = story ? episodeSections(story, read) : [];
  const fold = seasonsFold(sections);
  // An episode's touch and hold: Up Next's Play Now, Play Next and Play Later (useQueueMenu).
  const queueFor = (row: EpisodeRow) => {
    const item = story ? episodeItem(row, story, language) : null;
    return item ? () => queueMenu(item) : undefined;
  };
  // What there is about the series, each row told whether it's the first.
  const about: ((first: boolean) => React.ReactNode)[] = [];
  if (story?.last_recap || story?.last_recap_line) {
    about.push((first) => (
      <ReadRecapRow
        first={first}
        recap={story.last_recap}
        line={story.last_recap_line}
        language={language}
        tapped={tapped?.word ?? null}
        onTap={(word, x, y) => { haptic.tap(); setTapped({ word, x, y }); }}
      />
    ));
  }
  if (story?.so_far?.recaps.length) about.push((first) => <StorySoFar soFar={story.so_far!} first={first} />);
  if (story?.xray?.length) about.push((first) => <ReadStoryCharacters characters={story.xray!} read={story.read} first={first} />);

  return (
    <Screen
      title={name}
      largeTitle={false}
      toolbar={story ? (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel={`More for ${name}`}>
            <Stack.Toolbar.Menu inline title="Episode order">
              <Stack.Toolbar.MenuAction isOn={order === 'newest'} onPress={() => chooseOrder('newest')}>Newest first</Stack.Toolbar.MenuAction>
              <Stack.Toolbar.MenuAction isOn={order === 'oldest'} onPress={() => chooseOrder('oldest')}>Oldest first</Stack.Toolbar.MenuAction>
            </Stack.Toolbar.Menu>
            {story.running && !story.pinned ? (
              <Stack.Toolbar.MenuAction icon="pin" onPress={() => change(() => api.pinStory(storyId), "Couldn't pin this series. Try again.")}>Pin to the top</Stack.Toolbar.MenuAction>
            ) : null}
            {story.running ? (
              <Stack.Toolbar.MenuAction icon="stop.circle" destructive onPress={end}>End series</Stack.Toolbar.MenuAction>
            ) : (
              <Stack.Toolbar.MenuAction icon="play.circle" onPress={() => change(() => api.continueStory(storyId), "Couldn't continue this series. Try again.")}>Continue series</Stack.Toolbar.MenuAction>
            )}
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : error ? undefined : (
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon="ellipsis" accessibilityLabel={`More for ${name}`} disabled onPress={nothing} />
        </Stack.Toolbar>
      )}
    >
      <SheetScroll
        gap={space.xl}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        top={story ? (
          <BookShape color={color} size="large">
            <SeriesFace story={story} onOpen={onOpen} tapped={tapped?.word ?? null} onWord={(word, x, y) => setTapped({ word, x, y })} />
          </BookShape>
        ) : error ? undefined : (
          <Ghost><BookShape color={color} size="large"><SeriesFace story={sampleStory(language)} onOpen={nothing} tapped={null} onWord={nothing} /></BookShape></Ghost>
        )}
      >
        {error ? <ErrorNote message={error} onRetry={refresh} /> : null}
        {!story && !error ? (
          <Form loading gap={space.xl}>
            <Group>
              <FoldRow title="Last time" first open={false} onToggle={nothing}>{null}</FoldRow>
              <FoldRow title="Story so far" open={false} onToggle={nothing}>{null}</FoldRow>
              <NavRow label="Characters" value="4" onPress={nothing} />
            </Group>
            <Unread>
            <View>
              <ReadSeasonHeader title="Season 1" summary="3 of 10 read" open onToggle={nothing} />
              <Group>
                {[4, 3, 2, 1].map((n, i) => <EpisodeLine key={n} first={i === 0} row={{ kind: 'next', episode: n, title: ghostWords(12, language), textId: n, status: ghostWords(18), ready: false, stage: null }} onOpen={nothing} onReadAgain={nothing} />)}
              </Group>
            </View>
            </Unread>
          </Form>
        ) : null}
        {story ? (
          <>
            {about.length ? <Group>{about.map((row, i) => <React.Fragment key={i}>{row(i === 0)}</React.Fragment>)}</Group> : null}
            {orderSections(sections, order).map((section) => {
              const title = section.season > 0 ? `Season ${section.season}` : 'Episodes';
              const open = !fold || seasonOpen(sections, section.season, chosen);
              const toggle = () => {
                const now = { ...chosen, [section.season]: !open };
                setChosen(now);
                saveSeasonChoices(storyId, now);
              };
              return (
                <View key={section.season}>
                  <ReadSeasonHeader title={title} summary={seasonSummary(section)} open={open} onToggle={fold ? toggle : undefined} />
                  {open ? (
                    <Group>
                      {section.rows.map((row, i) => <EpisodeLine key={row.episode} row={row} first={i === 0} onOpen={onOpen} onReadAgain={onReadAgain} onQueue={queueFor(row)} />)}
                    </Group>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : null}
      </SheetScroll>
      <OnPaper>
        <GlossPopover
          tapped={tapped}
          language={spokenLanguage(language)}
          wordLanguage={language}
          // A word of "Last time" is looked up in the sense of its line.
          meaningLookup={(word) => api.wordMeaning(language, word.text, story?.last_recap_line?.words.includes(word) ? story.last_recap_line.english : undefined)}
          grammar={null}
          api={api}
          grammarChosen={{}}
          onGrammarChosen={() => undefined}
          flagged={false}
          onToggleFlag={null}
          onPlay={() => { if (tapped) onPlayWord(tapped.word.text, language, saidAs(language, tapped.word.text, tapped.word.translit)); }}
          onAddToDeck={null}
          onClose={() => setTapped(null)}
        />
      </OnPaper>
    </Screen>
  );
}

/** What's on the series' book: its name and what it's about, the episode it's on, and that episode's practice words and play button. */
function SeriesFace({ story, onOpen, tapped, onWord }: { story: StoryListItem; onOpen: (textId: number) => void; tapped: Word | null; onWord: (word: Word, x: number, y: number) => void }) {
  const c = useTheme();
  const next = story.next;
  return (
    <View style={{ paddingVertical: space.l, paddingLeft: space.l, paddingRight: space.l + space.xs, paddingBottom: space.xl, gap: space.s }}>
      <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{story.running ? seasonName(story) : 'Ended series'}</Text>
      <Text accessibilityRole="header" style={{ ...type.hero, fontSize: 28, lineHeight: 34, color: c.text }}>{storyName(story)}</Text>
      {story.about ? <Text style={{ ...type.subhead, color: c.textSecondary, lineHeight: 21 }}>{story.about}</Text> : null}
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{storyAt(story)}</Text>
      {story.running && story.writing && !next ? <MakingSteps steps={textSteps(story.stage)} /> : null}
      {next && next.stretch.length > 0 ? <PracticeWordRow words={next.stretch} practice={next.practice} tapped={tapped} onTap={onWord} /> : null}
      {next ? <Button unread label={`Play episode ${next.episode}`} onPress={() => onOpen(next.id)} style={{ marginTop: space.s }} /> : null}
    </View>
  );
}

function EpisodeLine({ row, first, onOpen, onReadAgain, onQueue }: { row: EpisodeRow; first: boolean; onOpen: (textId: number) => void; onReadAgain: (text: PastText) => void; onQueue?: () => void }) {
  const c = useTheme();
  const ready = row.kind === 'next' && row.ready;
  const tappable = row.kind === 'read' || row.textId !== null;
  const detail = row.kind === 'read' ? 'Already read' : row.status;
  const writing = row.kind === 'next' && row.textId === null && row.status.startsWith('Writing');
  return (
    <HoverPressable
      disabled={!tappable}
      onPress={() => {
        haptic.tap();
        if (row.kind === 'read') onReadAgain(row.text);
        else if (row.textId !== null) onOpen(row.textId);
      }}
      onLongPress={onQueue}
      accessibilityRole="button"
      accessibilityState={{ disabled: !tappable }}
      accessibilityLabel={tappable ? `Episode ${row.episode}. "${row.title}". ${detail}` : detail}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.l, backgroundColor: pressed ? c.fill : 'transparent', opacity: tappable ? 1 : 0.6 })}
    >
      {first ? null : <Divider inset={space.l} />}
      <Text style={{ ...type.sheetTitle, minWidth: 28, textAlign: 'center', color: ready ? c.accentInk : c.textSecondary, fontVariant: ['tabular-nums'] }}>{row.episode}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        {/* An episode not written yet has no title of its own, so its status is all there is to say. */}
        {tappable ? <Text style={{ ...type.headline, color: c.text }}>{row.title}</Text> : null}
        {row.kind === 'read' ? (
          row.text.title_english ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{row.text.title_english}</Text> : null
        ) : <Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text>}
        {writing && row.kind === 'next' ? <MakingSteps steps={textSteps(row.stage)} /> : null}
      </View>
      {row.kind === 'read' ? <Icon name="checkmark" size={16} color={c.goodInk} weight="bold" /> : ready ? <Icon name="play.fill" size={16} color={c.text} /> : null}
    </HoverPressable>
  );
}
