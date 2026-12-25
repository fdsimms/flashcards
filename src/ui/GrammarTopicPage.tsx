import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../core/failure';
import { ghostWords } from '../core/ghost';
import { ApiError, type Api, type GrammarTopic, type Language } from '../reader/api';
import { TOPIC_POLL_MS, topicWriting } from '../reader/topics';
import { GrammarExamples, GrammarExamplesSkeleton } from './GrammarExamples';
import { GrammarExplanation } from './reader/GrammarExplanation';
import { useGrammarGlossing } from './useGrammarGlossing';
import { Ghost } from './Ghost';
import { Button, Card, ErrorNote, Group, Help, NavRow, Screen, Section, SECTION_GAP, Text } from './kit';
import { LanguageTitle } from './LanguageLine';
import { MakingCard } from './MakingCard';
import { SheetScroll } from './SheetScroll';
import { space, type, usePaper, useTheme } from './theme';
import { WrittenByClaude } from './WrittenByClaude';

/**
 * A grammar topic's page (Your topics): what Claude wrote for the topic, laid out as a point's page is, with
 * a notice that it isn't checked against a grammar book (code only checks the vocabulary and format). While
 * it's being written the screen asks the server again every few seconds. Practice is Situations with the
 * topic as its focus. Nothing here grades a card, schedules anything or counts as exposure.
 */
export function GrammarTopicPage({ api, id, known, onSituations, onDeleted }: {
  api: Api;
  id: number;
  /** Its title and language where the page was opened from a list, shown while the rest is read. */
  known?: Pick<GrammarTopic, 'title' | 'language'>;
  /** Opens Situations practicing this topic. */
  onSituations: (topic: GrammarTopic) => void;
  /** Leaves after the topic is deleted. */
  onDeleted: () => void;
}) {
  const c = usePaper();
  const glossing = useGrammarGlossing();
  const [topic, setTopic] = useState<GrammarTopic | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [generation, setGeneration] = useState(0);
  // What was asked for, whose button spins, until the server has taken it.
  const [doing, setDoing] = useState<'page' | 'examples' | 'delete' | null>(null);
  const busy = doing !== null;
  const acting = useRef(false);

  const fail = (e: unknown, what: string) => setError(e instanceof ApiError ? e.message : failureText(e, { what, next: 'Try again.' }));

  const load = useCallback(async () => {
    try {
      setTopic(await api.topic(id));
      setError(null);
    } catch (e) {
      fail(e, "Couldn't load this topic.");
    }
  }, [api, id]);
  useEffect(() => { load(); }, [load]);

  // New examples replace the old: translations opened on the old ones start closed on the new.
  const examplesKey = topic?.examples.map((e) => e.line).join('|') ?? '';
  useEffect(() => { setGeneration((g) => g + 1); }, [examplesKey]);

  // While the server is writing, ask again until it's done.
  const writing = !!topic && topicWriting(topic);
  useEffect(() => {
    if (!writing) return;
    const timer = setTimeout(load, TOPIC_POLL_MS);
    return () => clearTimeout(timer);
  }, [writing, topic, load]);

  const start = async (which: 'page' | 'examples', call: () => Promise<GrammarTopic>, what: string) => {
    if (acting.current) return;
    acting.current = true;
    setDoing(which);
    setError(null);
    try {
      setTopic(await call());
    } catch (e) {
      fail(e, what);
    } finally {
      acting.current = false;
      setDoing(null);
    }
  };

  const rewrite = () => Alert.alert('Write this page again?', 'The page and its examples are replaced.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Write again', onPress: () => start('page', () => api.rewriteTopic(id), "Couldn't start rewriting the page.") },
  ]);
  const remove = () => Alert.alert('Delete this topic?', topic ? `"${topic.title}" and its page are deleted.` : '', [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete', style: 'destructive',
      onPress: async () => {
        if (acting.current) return;
        acting.current = true;
        setDoing('delete');
        try {
          await api.deleteTopic(id);
          onDeleted();
        } catch (e) {
          fail(e, "Couldn't delete the topic.");
        } finally {
          acting.current = false;
          setDoing(null);
        }
      },
    },
  ]);

  const written = topic?.created_at ? new Date(topic.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  const hasPage = !!topic && topic.lead.length > 0;
  const named = topic ?? known;
  const loading = !topic && !error;

  return (
    <Screen>
      <SheetScroll gap={SECTION_GAP} top={named ? <LanguageTitle language={named.language}>{named.title}</LanguageTitle> : loading ? <Ghost quiet><LanguageTitle language="es">{ghostWords(18)}</LanguageTitle></Ghost> : undefined}>
        {error ? <ErrorNote message={error} onRetry={load} /> : null}
        {loading ? <TopicSkeleton language={known?.language ?? 'es'} /> : null}

        {topic && !hasPage && topic.status === 'writing' ? (
          <MakingCard title={topic.title} detail="Writing the page. Each example is checked against the words you know." />
        ) : null}

        {topic && !hasPage && topic.status === 'failed' ? (
          <Card>
            <Text style={{ ...type.headline, color: c.text }}>Couldn't write the page</Text>
            <Help>{topic.note ?? 'Try again, or name the topic another way.'}</Help>
            <Button label="Write the page" onPress={() => start('page', () => api.rewriteTopic(id), "Couldn't start writing the page.")} busy={doing === 'page'} disabled={busy} />
            <Button label="Delete topic" variant="destructive" onPress={remove} busy={doing === 'delete'} disabled={busy} />
          </Card>
        ) : null}

        {topic && hasPage ? (
          <>
            <WrittenByClaude on={written}>
              {topic.note ? <Text style={{ ...type.subhead, color: c.danger }}>{topic.note}</Text> : null}
            </WrittenByClaude>

            <View style={{ gap: space.m }}>
              <Text style={{ ...type.headline, color: c.text }}>{topic.lead}</Text>
              <GrammarExplanation language={topic.language} explanation={topic.explanation} glossing={{ api, ...glossing }} />
            </View>

            <Section title="Examples">
              <GrammarExamples
                language={topic.language}
                examples={topic.examples.map((e) => ({ ...e, source: { label: 'Written for this topic' } }))}
                generation={generation}
                action={{ label: 'More examples', onPress: () => start('examples', () => api.moreTopicExamples(id), "Couldn't get more examples."), busy: busy || writing }}
              />
            </Section>

            <Section title="Practice">
              <Group>
                <NavRow first icon={{ name: 'bubble.left.and.bubble.right' }} label="Situations" detail="Act out a scene that needs it. Claude checks it." onPress={() => onSituations(topic)} />
              </Group>
            </Section>

            <View style={{ gap: space.s }}>
              <Button label="Write the page again" variant="secondary" onPress={rewrite} busy={doing === 'page'} disabled={busy || writing} />
              <Button label="Delete topic" variant="destructive" onPress={remove} busy={doing === 'delete'} disabled={busy} />
            </View>
          </>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}

/** A written page, the most likely thing to be opened, while it's read. */
function TopicSkeleton({ language }: { language: Language }) {
  const c = useTheme();
  return (
    <>
      <Ghost style={{ gap: SECTION_GAP }}>
        <WrittenByClaude on="Dec 10" />
        <View style={{ gap: space.m }}>
          <Text style={{ ...type.headline, color: c.text }}>{ghostWords(80)}</Text>
          {[190, 140].map((n) => <Text key={n} style={{ ...type.body, color: c.text }}>{ghostWords(n)}</Text>)}
        </View>
      </Ghost>
      <Section title="Examples"><GrammarExamplesSkeleton language={language} /></Section>
    </>
  );
}
