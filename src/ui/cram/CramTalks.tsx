import { Stack, useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert } from 'react-native';
import { showActionSheet } from '../actionSheet';
import { withoutTalk, type Cram, type CramTalk as Talk } from '../../core/cram';
import { failureText } from '../../core/failure';
import { USES_SERVER } from '../../core/serverCopy';
import type { Api } from '../../reader/api';
import type { AppRepo } from '../AppContext';
import { Form, Unread } from '../Ghost';
import { haptic } from '../haptics';
import { ErrorNote, Group, Help, NavRow, Screen } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { space } from '../theme';
import { saveCram, useCramAndLanguage } from '../useCrams';
import { useTextFont } from '../textMenu';
import { CramSaid } from './CramBits';
import { CramTalk } from './CramTalk';
import { sampleCram } from './sampleCram';
import { talkSizeMenu, useTalkSize } from './talkSize';

/** What the page is drawn from until the cram is read. */
const SAMPLE = sampleCram();

/**
 * A cram's talking points (its page's Your plan): each folded to its title and what it holds, one open
 * at a time (the first to begin with). Its ⋯ menu edits one of its lines to say (Read & Listen checks the
 * new one) or removes it. "Talk about something else" starts planning's first step again, which adds
 * another.
 */
export function CramTalks({ repo, api, id }: { repo: AppRepo; api: Api | null; id: string }) {
  const router = useRouter();
  const { cram: found, language, waiting } = useCramAndLanguage(repo, id);
  const loading = !found || waiting;
  const cram = found ?? SAMPLE;
  const [size, chooseSize] = useTalkSize();
  const font = useTextFont(language);
  const talks = cram.themes ?? [];
  // The one open: undefined opens the first, so it's open once the cram has loaded; null is all folded.
  const [chosen, setOpenTalk] = useState<string | null>();
  const openTalk = chosen === undefined ? talks[0]?.title : chosen;
  const [problem, setProblem] = useState<string>();

  const keep = (next: Cram, what: string) => saveCram(repo, next).catch((e) => setProblem(failureText(e, { what, next: 'Try again.' })));
  const editLine = (talk: Talk, index: number) => router.push({ pathname: '/cram-line', params: { id: cram.id, title: talk.title, index: String(index) } });
  const talkMenu = (talk: Talk) => {
    haptic.tap();
    // Editing has Read & Listen check the new line, so it's offered only while that's on.
    const says = talk.says ?? [];
    const editable = says.length > 0 && !!api;
    const options = [...(editable ? ["Edit what you'll say"] : []), 'Remove', 'Cancel'];
    showActionSheet(
      { title: talk.title, options, destructiveButtonIndex: options.length - 2, cancelButtonIndex: options.length - 1 },
      (i) => {
        if (editable && i === 0) {
          if (says.length === 1) { editLine(talk, 0); return; }
          showActionSheet(
            { title: 'Which line?', options: [...says.map((l) => l.text), 'Cancel'], cancelButtonIndex: says.length },
            (n) => { if (n < says.length) editLine(talk, n); },
          );
        } else if (i === options.length - 2) {
          Alert.alert(`Remove "${talk.title}"?`, 'What you would say and its questions are removed from the cram. Its words stay.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Remove', style: 'destructive', onPress: () => void keep(withoutTalk(cram, talk.title), "Couldn't remove the talking point.") },
          ]);
        }
      },
    );
  };

  return (
    <Screen
      title="Talking points"
      largeTitle={false}
      toolbar={!loading && talks.length ? <Stack.Toolbar placement="right">{talkSizeMenu(size, chooseSize, font)}</Stack.Toolbar> : undefined}
    >
      <SheetScroll>
        <Form loading={loading} gap={space.l}>
          <Unread>
            {talks.map((talk) => (
              <CramTalk
                key={talk.title}
                repo={repo}
                talk={talk}
                language={language}
                size={size}
                open={openTalk === talk.title}
                onToggle={() => setOpenTalk(openTalk === talk.title ? null : talk.title)}
                onMenu={() => talkMenu(talk)}
              />
            ))}
          </Unread>
          {!talks.length ? <Help>No talking points yet. Say what you want to talk about, and Claude writes them from your words.</Help> : null}
          {!cram.finishedAt ? (
            <CramSaid known={!!found}><Group>
              <NavRow
                first
                icon={{ name: 'sparkles' }}
                label={talks.length ? 'Talk about something else' : 'Say what you want to talk about'}
                detail={!api ? USES_SERVER : !language && !loading ? "Choose the cram's language first (Edit)." : 'Say it in English, and Claude writes what you would say from your words.'}
                disabled={!api || (!language && !loading)}
                onPress={() => { haptic.tap(); router.push({ pathname: '/cram-say', params: { id: cram.id } }); }}
              />
            </Group></CramSaid>
          ) : null}
          {problem ? <ErrorNote message={problem} /> : null}
        </Form>
      </SheetScroll>
    </Screen>
  );
}
