import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { failureText } from '../../core/failure';
import { isOffline } from '../../core/held';
import type { JournalHome, Language } from '../../reader/api';
import { preview, writtenWhen } from '../../reader/journal';
import { LANGUAGES } from '../../reader/languages';
import { useHeldJournal, heldJournal } from '../held';
import { homeCopy, journalDrafts, keepHomeCopy, useJournalDrafts } from '../journal/journalWork';
import { CardStack } from '../CardPile';
import { Button, ErrorNote, Group, Help, Loading, Meter, NavRow, Section, SectionTitle, Text, TextButton } from '../kit';
import { space, type, usePaper } from '../theme';
import { useDayStartsAt } from '../useDayStartsAt';
import type { ToolScreenProps } from './index';
import { NeedsReadAndListen } from './NeedsReadAndListen';
import { ToolScreen, useToolLanguage } from './ToolScreen';

/**
 * The journal (src/reader/journal.ts) in the Practice tab: Write an entry, the day's idea with a few of the
 * words being learned, the mistakes made most in the last 60 days (Situations' and Sentences' too), entries waiting to be checked,
 * and the entries kept. Read from Read & Listen's server; the last copy shows offline, where an entry can still
 * be written and is checked later. Nothing here grades a card.
 */
export function JournalTool({ tool, repo, readerApi, params }: ToolScreenProps) {
  const c = usePaper();
  const router = useRouter();
  const [language, setLanguage] = useToolLanguage(tool, params.language);
  const [home, setHome] = useState<{ language: Language; home: JournalHome; copy: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const held = useHeldJournal().filter((h) => h.language === language);
  const draft = useJournalDrafts().find((d) => d.language === language && d.text.trim());
  const asking = useRef(0);
  const hour = useDayStartsAt(repo);

  const load = useCallback(async () => {
    if (!readerApi) return;
    const mine = ++asking.current;
    setError(null);
    try {
      const got = await readerApi.journal(language);
      if (asking.current !== mine) return;
      setHome({ language, home: got, copy: false });
      void keepHomeCopy(language, got);
    } catch (e) {
      if (asking.current !== mine) return;
      const kept = isOffline(e) ? await homeCopy(language) : null;
      if (asking.current !== mine) return;
      if (kept) setHome({ language, home: kept, copy: true });
      else setError(failureText(e, { what: "Couldn't open your journal.", next: 'Try again.' }));
    }
  }, [readerApi, language]);
  // Again each time it comes back into view: an entry checked or deleted changes it.
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const shown = home?.language === language ? home.home : null;
  const open = (params: Record<string, string>) => router.push({ pathname: '/journal-entry', params: { language, ...params } });
  const words = shown?.idea.words.map((w) => w.word).join('\n') ?? '';

  // The day's idea, on a card on the table; everything already written is on the sheet under it.
  const idea = shown && readerApi ? (
    <CardStack>
      <View style={{ gap: space.s }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>An idea, if you want one</Text>
        <Text style={{ ...type.sheetTitle, color: c.text }}>{shown.idea.prompt}</Text>
        {shown.idea.words.length ? (
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Words you're learning: ${shown.idea.words.map((w) => w.word).join(', ')}`}</Text>
        ) : null}
        <Button label="Write about this" variant="secondary" style={{ marginTop: space.xs }} onPress={() => open({ prompt: shown.idea.prompt, words })} />
      </View>
    </CardStack>
  ) : undefined;
  let content: React.ReactNode;
  if (!readerApi) {
    content = <NeedsReadAndListen name={tool.title} body={tool.summary} />;
  } else if (error && !shown) {
    content = <ErrorNote message={error} onRetry={() => void load()} />;
  } else if (!shown) {
    content = <Loading />;
  } else {
    const max = Math.max(1, ...shown.kinds.map((k) => k.count));
    content = (
      <>
        {home?.copy ? <Help>{"Read & Listen can't be reached, so this is your journal as it was last opened. You can still write an entry: it's checked once it can be reached."}</Help> : null}
        {!shown.checks ? <Help>{"Your Read & Listen server has no Claude key, so it can't check entries. Add the key to the server's settings, then open this again."}</Help> : null}
        {shown.kinds.length ? (
          <View style={{ gap: space.m }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.m }}>
              <View style={{ flex: 1 }}><SectionTitle>What you keep getting wrong</SectionTitle></View>
              <TextButton label="All" accessibilityLabel="All your mistakes" onPress={() => router.push({ pathname: '/journal-mistakes', params: { language } })} />
            </View>
            {shown.kinds.slice(0, 3).map((k) => (
              <View key={k.group} accessible accessibilityLabel={`${k.name}, ${k.count} times`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
                <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{k.name}</Text>
                <Meter width={60} value={k.count / max} color={c.danger} />
                <Text style={{ ...type.footnote, color: c.textSecondary, minWidth: 20, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{k.count}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {held.length ? (
          <Group>
            {held.map((h, i) => (
              <NavRow
                key={h.key}
                first={i === 0}
                label={preview(h.text)}
                detail={h.problem ?? 'Checked when Read & Listen can be reached.'}
                onPress={async () => {
                  if (!h.problem) return;
                  // A refused one goes back to being written, to check again; opened once it's the draft.
                  await journalDrafts.update((list) => [...list.filter((d) => d.language !== h.language), { language: h.language, text: h.text, prompt: h.prompt, key: h.key, entryId: h.entryId }]);
                  await heldJournal.update((list) => list.filter((x) => x.key !== h.key));
                  open({});
                }}
                disabled={!h.problem}
              />
            ))}
          </Group>
        ) : null}
        {shown.entries.length ? (
          <Section title="Entries">
            <Group>
              {shown.entries.map((e, i) => (
                <NavRow
                  key={e.id}
                  first={i === 0}
                  label={preview(e.text)}
                  detail={writtenWhen(e.created_at, new Date(), hour)}
                  value={e.fixed ? `${e.fixed} fixed` : 'All right'}
                  onPress={() => open({ id: String(e.id) })}
                  disabled={home?.copy}
                />
              ))}
            </Group>
          </Section>
        ) : (
          <Help>{`Write about anything in ${LANGUAGES[language].name}. Claude checks it sentence by sentence.`}</Help>
        )}
      </>
    );
  }

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={setLanguage}
      shown={false}
      onRandomize={() => void load()}
      onShow={() => {}}
      onMark={() => {}}
      actions={readerApi ? { primary: { label: draft ? 'Go on with your entry' : 'Write an entry', onPress: () => open(draft ? {} : { words }) } } : undefined}
      footer={readerApi ? undefined : false}
      top={idea}
    >
      {content}
    </ToolScreen>
  );
}
