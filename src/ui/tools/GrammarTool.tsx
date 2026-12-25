import { Stack, useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import { grammarPointsFor } from '../../core/grammar';
import type { DrillState } from '../../core/grammarDrills';
import { ApiError, type GrammarCardStage, type GrammarTopicRow, type Language } from '../../reader/api';
import { LANGUAGES, flaggedName } from '../../reader/languages';
import { FLAG_IMAGES } from '../flagImages';
import { topicLine } from '../../reader/topics';
import { grammarBook } from '../../tools/grammarBook/book';
import { BookContents } from '../grammarBook/BookContents';
import { grammarTag } from '../grammarTag';
import { Form } from '../Ghost';
import { Button, ErrorNote, Group, Help, NavRow, Screen, Section, SwipeAction, SwipeToReveal } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { usePaper } from '../theme';
import { GrammarDrill } from './GrammarDrill';
import type { ToolScreenProps } from './index';
import { NeedsReadAndListen } from './NeedsReadAndListen';
import { useToolLanguage } from './ToolScreen';

/**
 * The Grammar screen (docs/grammar.md, steps 4 and 5): a language's points, in the language chosen in
 * the header's menu and the order they're learned, each with the choice made for it. A point opens its
 * page, where it's read about and practiced. Nothing here is on a schedule: a point comes back as its own
 * card in Review (src/tools/grammarCards.ts). Opened with `points` (from a point's page), it goes straight
 * to a drill on them and closes after. A language with a grammar book (src/tools/grammarBook/) shows the book's
 * contents in place of the list, with Read & Listen off too.
 */
export function GrammarTool({ tool, repo, readerApi, params, onClose }: ToolScreenProps) {
  const c = usePaper();
  const router = useRouter();
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  const [choices, setChoices] = useState<Record<string, DrillState> | null>(null);
  const [cards, setCards] = useState<Record<string, GrammarCardStage>>();
  const [hour, setHour] = useState(4);
  // Your topics in the language; null until known, and after a failed request (a server older than topics has none).
  const [topics, setTopics] = useState<{ language: Language; rows: GrammarTopicRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The topic row slid open on its Delete action; one at a time.
  const [openTopic, setOpenTopic] = useState<number | null>(null);
  const [drilling, setDrilling] = useState<string[] | null>(() => {
    try { return params.points ? (JSON.parse(params.points) as string[]) : null; } catch { return null; }
  });
  const opened = !!params.points;

  const load = useCallback(async () => {
    setError(null);
    try {
      setHour((await repo.collectionSettings()).dayStartsAtHour);
      if (!readerApi) return;
      const got = await readerApi.grammarChoices();
      setChoices(got.choices);
      setCards(got.cards);
      readerApi.topics(language).then((r) => setTopics({ language, rows: r.topics })).catch(() => setTopics(null));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : failureText(e, { what: "Couldn't load your grammar choices.", next: 'Try again.' }));
    }
  }, [repo, readerApi, language]);
  // Again each time the screen comes back into view: a choice made on a point's page changes its tag.
  useFocusEffect(useCallback(() => { if (!drilling) load(); }, [load, drilling]));

  const confirmDeleteTopic = (t: GrammarTopicRow) => Alert.alert('Delete this topic?', `"${t.title}" and its page are deleted.`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete', style: 'destructive',
      onPress: async () => {
        try {
          await readerApi?.deleteTopic(t.id);
          setTopics((p) => (p ? { ...p, rows: p.rows.filter((r) => r.id !== t.id) } : p));
        } catch (e) {
          Alert.alert("Couldn't delete the topic", e instanceof ApiError ? e.message : failureText(e, { next: 'Try again.' }));
        }
      },
    },
  ]);

  if (drilling && readerApi) {
    return (
      <GrammarDrill
        api={readerApi}
        repo={repo}
        points={drilling}
        // A grammar lesson opens a short round (`count`); the Grammar tool's own rounds are the usual length.
        count={opened && params.count ? Number(params.count) || undefined : undefined}
        onDone={() => { if (opened) onClose(); else setDrilling(null); }}
      />
    );
  }

  const now = new Date();
  const points = grammarPointsFor(language);
  const name = LANGUAGES[language].name;
  const open = (pointId: string) => router.push({ pathname: '/read-grammar-point', params: { id: pointId } });
  const book = grammarBook(language);
  const yourTopics = topics && topics.language === language ? (
    <Section title="Your topics">
      {topics.rows.length ? (
        <Group>
          {topics.rows.map((t, i) => (
            <SwipeToReveal
              key={t.id}
              open={openTopic === t.id}
              onOpenChange={(o) => setOpenTopic(o ? t.id : null)}
              onFullSwipe={() => confirmDeleteTopic(t)}
              action={<SwipeAction destructive icon="trash" label="Delete" accessibilityLabel={`Delete "${t.title}"`} onPress={() => { setOpenTopic(null); confirmDeleteTopic(t); }} />}
            >
              {/* Tapping a row that's slid open closes it, rather than opening the topic. */}
              <NavRow first={i === 0} label={t.title} detail={topicLine(t, now, hour)} onPress={() => (openTopic === t.id ? setOpenTopic(null) : router.push({ pathname: '/grammar-topic', params: { id: String(t.id), title: t.title, language } }))} />
            </SwipeToReveal>
          ))}
        </Group>
      ) : null}
      <Button label="New topic" variant="secondary" onPress={() => router.push({ pathname: '/grammar-topic-new', params: { language } })} />
      <Help>Written by Claude, not checked against a grammar book.</Help>
    </Section>
  ) : null;
  return (
    <Screen
      // The book has its name on the page.
      title={book ? undefined : tool.title}
      largeTitle={false}
      toolbar={(
        <Stack.Toolbar placement="right">
          {tool.languages.length > 1 ? <Stack.Toolbar.Menu title="Language" icon={FLAG_IMAGES[language]} iconRenderingMode="original" accessibilityLabel={`Language: ${name}. Change the language`}>
            {tool.languages.map((l) => (
              <Stack.Toolbar.MenuAction key={l} isOn={l === language} onPress={() => setLanguage(l)}>{flaggedName(l)}</Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu> : null}
          <Stack.Toolbar.Button icon="gearshape" accessibilityLabel="Practice settings" onPress={() => router.push({ pathname: '/settings-page', params: { page: 'practice' } })} />
        </Stack.Toolbar>
      )}
    >
      {book ? <BookContents key={language} language={language} choices={choices ?? undefined} cards={cards}>{yourTopics}</BookContents> : <SheetScroll>
        {!readerApi ? (
          <NeedsReadAndListen name={tool.title} body={tool.summary} />
        ) : error ? (
          <ErrorNote message={error} onRetry={load} />
        ) : (
          <>
            {points.length ? (
              // The points are the app's own: only the choice made for each is still being read.
              <Form loading={!choices} gap={0}>
                <Group>
                  {points.map((p, i) => (
                    <NavRow key={p.id} first={i === 0} label={p.name} badge={grammarTag(c, choices?.[p.id] ?? 'unset')} onPress={() => open(p.id)} />
                  ))}
                </Group>
              </Form>
            ) : <Help>{`No ${name} grammar points yet.`}</Help>}
            {choices ? yourTopics : null}
          </>
        )}
      </SheetScroll>}
    </Screen>
  );
}
